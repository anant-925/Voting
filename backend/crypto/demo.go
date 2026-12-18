package crypto

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"time"
)

// One synthetic election per database. These credentials are linkable by the
// issuer and must never be used for secret ballots.
func NewDemoContext(key [32]byte) *CryptoContext {
	return &CryptoContext{demoKey: key}
}
func (cc *CryptoContext) mac(domain string, data []byte) []byte {
	m := hmac.New(sha256.New, cc.demoKey[:])
	m.Write([]byte(domain))
	m.Write([]byte{0})
	m.Write(data)
	return m.Sum(nil)
}
func (cc *CryptoContext) ReceiptMAC(id, pin string) string {
	return hex.EncodeToString(cc.mac("receipt:"+id, []byte(pin)))
}
func (cc *CryptoContext) DemoCredential(voter, kiosk string, now time.Time) []byte {
	payload := binary.BigEndian.AppendUint64(nil, uint64(now.Unix()))
	payload = append(payload, cc.mac("voter", []byte(voter))...)
	return append(payload, cc.mac("cast:"+kiosk, payload)...)
}
func (cc *CryptoContext) CheckDemoCredential(token []byte, kiosk string, now time.Time) (string, bool) {
	if cc.demoKey == [32]byte{} || kiosk == "" || len(token) != 72 || !hmac.Equal(token[40:], cc.mac("cast:"+kiosk, token[:40])) {
		return "", false
	}
	issued := time.Unix(int64(binary.BigEndian.Uint64(token)), 0)
	if now.Before(issued) || now.Sub(issued) >= 10*time.Minute {
		return "", false
	}
	return SHA256Hash(token[8:40]), true
}

func (cc *CryptoContext) RetryReceipt(id string, token []byte, ciphertext, nonce, pin string) string {
	payload := SHA256Hash(token) + SHA256HashString(ciphertext) + SHA256HashString(nonce) + SHA256HashString(pin)
	return hex.EncodeToString(cc.mac("retry:"+id, []byte(payload)))
}
