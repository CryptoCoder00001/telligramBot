import SignClient from '@walletconnect/sign-client'
import type { SessionTypes } from '@walletconnect/types'
import QRCode from 'qrcode'
import { config, WC_CHAIN } from '../config'
import { prisma } from '../db/prisma'
import { CONTRACT_ADDRESS } from './contract'

// ── Singleton sign client ─────────────────────────────────────────────────

let _client: InstanceType<typeof SignClient> | null = null

export async function getSignClient() {
  if (_client) return _client

  _client = await SignClient.init({
    projectId: config.WALLETCONNECT_PROJECT_ID,
    metadata: {
      name:        'AQPOL Investment Bot',
      description: 'Decentralized investment on Polygon via Telegram',
      url:         'https://t.me/your_bot_username',
      icons:       ['https://avatars.githubusercontent.com/u/37784886'],
    },
  })

  // When wallet disconnects from their side → clear DB
  _client.on('session_delete', async ({ topic }) => {
    console.log(`[WC] Session deleted by wallet: ${topic}`)
    await prisma.user.updateMany({
      where: { wcTopic: topic },
      data:  { wcTopic: null, wcSessionJson: undefined, walletAddress: null },
    })
  })

  _client.on('session_expire', async ({ topic }) => {
    console.log(`[WC] Session expired: ${topic}`)
    await prisma.user.updateMany({
      where: { wcTopic: topic },
      data:  { wcTopic: null, wcSessionJson: undefined, walletAddress: null },
    })
  })

  // Log restored sessions on startup
  const sessions = _client.session.getAll()
  console.log(`[WC] Restored ${sessions.length} session(s) from storage`)

  return _client
}

// ── Check if a stored session topic is still valid ────────────────────────

export async function isSessionActive(topic: string): Promise<boolean> {
  try {
    const client  = await getSignClient()
    const session = client.session.get(topic)
    if (!session) return false
    // Check expiry (WC stores as Unix seconds)
    return session.expiry > Math.floor(Date.now() / 1000) + 30
  } catch {
    return false
  }
}

// ── Connect — returns { uri, qrBuffer, sessionPromise } ───────────────────

export interface ConnectResult {
  uri:             string
  qrBuffer:        Buffer
  sessionPromise:  Promise<SessionTypes.Struct>
}

export async function createWalletConnection(): Promise<ConnectResult> {
  const client = await getSignClient()

  const { uri, approval } = await client.connect({
    requiredNamespaces: {
      eip155: {
        methods: ['eth_sendTransaction'],
        chains:  [WC_CHAIN],
        events:  ['chainChanged', 'accountsChanged'],
      },
    },
  })

  if (!uri) throw new Error('WalletConnect did not return a URI')

  const qrBuffer = await QRCode.toBuffer(uri, { type: 'png', width: 400 })

  return {
    uri,
    qrBuffer,
    sessionPromise: approval(),
  }
}

// ── Extract wallet address from session ───────────────────────────────────

export function getAddressFromSession(session: SessionTypes.Struct): string {
  const accounts = session.namespaces['eip155']?.accounts ?? []
  if (accounts.length === 0) throw new Error('No accounts found in WalletConnect session')
  // Format: "eip155:137:0x..."
  return accounts[0].split(':')[2]
}

// ── Send a transaction request through an active session ─────────────────

export interface TxRequest {
  from:  string
  to:    string
  data:  string
  value?: string // hex-encoded wei
}

export async function sendWalletConnectTx(
  topic: string,
  tx: TxRequest,
): Promise<string> {
  const client = await getSignClient()

  const txHash = await client.request<string>({
    topic,
    chainId: WC_CHAIN,
    request: {
      method: 'eth_sendTransaction',
      params: [
        {
          from:  tx.from,
          to:    tx.to,
          data:  tx.data,
          value: tx.value ?? '0x0',
        },
      ],
    },
  })

  return txHash
}

// ── Disconnect a session ──────────────────────────────────────────────────

export async function disconnectSession(topic: string): Promise<void> {
  try {
    const client = await getSignClient()
    await client.disconnect({ topic, reason: { code: 6000, message: 'User disconnected' } })
  } catch {
    // Session may already be gone
  }
  await prisma.user.updateMany({
    where: { wcTopic: topic },
    data:  { wcTopic: null, wcSessionJson: undefined, walletAddress: null },
  })
}

// ── Build a contract tx payload ───────────────────────────────────────────

export function buildContractTx(
  from:      string,
  calldata:  `0x${string}`,
  valueWei?: bigint,
): TxRequest {
  return {
    from,
    to:    CONTRACT_ADDRESS,
    data:  calldata,
    value: valueWei ? `0x${valueWei.toString(16)}` : '0x0',
  }
}
