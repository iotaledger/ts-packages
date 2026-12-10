---
'@iota/iota-sdk': minor
---

Add `IotaClient.getSmartAccounts()`, which lists the `SmartAccount` objects a public key is attached to, and `smartAccountKeyId()`, which computes the id the network indexes a key under. That id is not the key's address: the two coincide for Secp256k1, Secp256r1 and Passkey, and differ for Ed25519 and MultiSig.
