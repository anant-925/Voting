import { expect, test, vi } from 'vitest'
import api, { submitVote, verifyReceipt } from '../src/services/api'

const ballot = {
  vote_encrypted: 'ciphertext', nonce: 'iv', blind_signature: 'credential',
  kiosk_id: 'kiosk', timestamp_cast: new Date().toISOString(),
}
test('lost response reuses the exact ballot and request ID', async () => {
  const send = vi.fn().mockRejectedValueOnce(new Error('connection lost'))
    .mockResolvedValueOnce({ data: { status: 'RECORDED', receipt_id: 'receipt' } })
  api.defaults.adapter = send
  expect((await submitVote(ballot)).receipt_id).toBe('receipt')
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0][0].data).toEqual(send.mock.calls[1][0].data)
  expect(JSON.parse(send.mock.calls[0][0].data)).toMatchObject({
    request_id: expect.stringMatching(/^[0-9a-f]{32}$/), vote_nonce: 'iv', blind_signature: 'credential',
  })
})
test('duplicate response is final', async () => {
  const send = vi.fn().mockRejectedValue({response:{status:409,data:{error:'duplicate'}}})
  api.defaults.adapter = send
  await expect(submitVote(ballot)).rejects.toMatchObject({code:'409'})
  expect(send).toHaveBeenCalledTimes(1)
})
test('two transport failures leave an unknown recording state', async () => {
  const send = vi.fn().mockRejectedValue(new Error('disconnected'))
  api.defaults.adapter = send
  await expect(submitVote(ballot)).rejects.toThrow('Recording status unknown')
  expect(send).toHaveBeenCalledTimes(2)
})
test('receipt and PIN stay out of the URL', async () => {
  const send = vi.fn().mockResolvedValue({data:{found:true,counted:false}})
  api.defaults.adapter = send
  expect(await verifyReceipt('example','1234')).toEqual({found:true,counted:false})
  const config=send.mock.calls[0][0]
  expect(config.method).toBe('post')
  expect(config.params).toBeUndefined()
  expect(config.url).toBe('/api/v1/public/verify-receipt')
  expect(JSON.parse(config.data)).toEqual({receipt_id:'example',receipt_pin:'1234'})
})
