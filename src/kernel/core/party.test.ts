import type { AccountData } from '../../types/accounts'
import type { FriendRecord } from '../../types/friends'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ElectronAPIEventKeys } from '../../config/constants/main-process'
import { Party } from './party'

const mock = vi.hoisted(() => ({
  send: vi.fn(),
  error: vi.fn(),
  updateFriendsFile: vi.fn(),
  getFriendsFile: vi.fn(),
  searchUserByDisplayName: vi.fn(),
  fetchParty: vi.fn(),
  invite: vi.fn(),
}))

vi.mock('../runtime-log', () => ({ RuntimeLog: { error: mock.error } }))
vi.mock('../startup/windows/main', () => ({
  MainWindow: { instance: { webContents: { send: mock.send } } },
}))
vi.mock('../startup/accounts', () => ({ AccountsManager: {} }))
vi.mock('../startup/automation', () => ({ Automation: {} }))
vi.mock('../startup/data-directory', () => ({
  DataDirectory: {
    getFriendsFile: mock.getFriendsFile,
    updateFriendsFile: mock.updateFriendsFile,
  },
}))
vi.mock('./mcp/storage-transfer', () => ({ MCPStorageTransfer: {} }))
vi.mock('./authentication', () => ({
  Authentication: { verifyAccessToken: async () => 'test-token' },
}))
vi.mock('./claim-rewards', () => ({ ClaimRewards: {} }))
vi.mock('./lookup', () => ({
  LookupManager: { searchUserByDisplayName: mock.searchUserByDisplayName },
}))
vi.mock('../../services/endpoints/friends', () => ({
  addFriend: vi.fn(),
  getFriend: vi.fn(),
}))
vi.mock('../../services/endpoints/party', () => ({
  fetchParty: mock.fetchParty,
  invite: mock.invite,
  removeInvite: vi.fn(),
  kick: vi.fn(),
}))

const account: AccountData = {
  accountId: 'owner', displayName: 'Owner', deviceId: 'device', secret: 'test',
}
const friend = { accountId: 'friend', displayName: 'Friend', invitations: 2 }

describe('party actions after the friends workspace migration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mock.getFriendsFile.mockResolvedValue({ friends: { friend: { ...friend } } })
    mock.updateFriendsFile.mockResolvedValue(undefined)
  })

  it('reports a saved friend as successful', async () => {
    mock.searchUserByDisplayName.mockResolvedValue({
      success: true, data: { id: 'new-friend', displayName: 'New Friend' },
    })

    await Party.addNewFriend(account, 'New Friend')

    expect(mock.updateFriendsFile).toHaveBeenCalledWith(expect.objectContaining({
      'new-friend': { accountId: 'new-friend', displayName: 'New Friend', invitations: 0 },
    }))
    expect(mock.send).toHaveBeenCalledWith(
      ElectronAPIEventKeys.PartyAddNewFriendActionNotification,
      expect.objectContaining({ success: true, errorMessage: null }),
    )
    expect(mock.error).not.toHaveBeenCalled()
  })

  it('reports a removed saved friend as successful', async () => {
    await Party.removeFriend(friend)

    expect(mock.updateFriendsFile).toHaveBeenCalledWith({})
    expect(mock.send).toHaveBeenCalledWith(
      ElectronAPIEventKeys.PartyRemoveFriendActionNotification,
      { status: true, displayName: 'Friend' },
    )
    expect(mock.error).not.toHaveBeenCalled()
  })

  it('persists invitation counts and reports successful invites', async () => {
    mock.fetchParty.mockResolvedValue({ data: { current: [{ id: 'party' }] } })
    mock.invite.mockResolvedValue(undefined)

    await Party.invite(account, ['friend'])

    expect(mock.invite).toHaveBeenCalledWith({
      accessToken: 'test-token', friendAccountId: 'friend', partyId: 'party',
    })
    expect(mock.updateFriendsFile).toHaveBeenCalledWith({
      friend: { ...friend, invitations: 3 },
    } satisfies FriendRecord)
    expect(mock.send).toHaveBeenCalledWith(
      ElectronAPIEventKeys.PartyInviteActionNotification,
      [{ accountId: 'friend', type: 'invite' }],
    )
    expect(mock.error).not.toHaveBeenCalled()
  })
})
