# Sigstore fixtures

Real Sigstore bundles for the World patch verifier (`Sources/Astra/Sigstore.swift`, `sigstore.mjs`), copied from
[sigstore-conformance](https://github.com/sigstore/sigstore-conformance) `test/assets/bundle-verify`
(commit c1624868f2fc2ad15a67159304d70e8d74703294, Apache License 2.0).

Every bundle signs `a.txt` from that suite. `happy-path` (`happy-path-v0.3`) and `happy-path-v0.3-new-mediaType`
are genuine keyless signatures made on Sigstore public good (Fulcio + Rekor v1) by the GitHub Actions workflow
`https://github.com/sigstore-conformance/extremely-dangerous-public-oidc-beacon/.github/workflows/extremely-dangerous-oidc-beacon.yml@refs/heads/main`
with issuer `https://token.actions.githubusercontent.com`. The others are the suite's `_fail` cases with the
same name, each broken in one way (the tests check which step refuses it). Where the suite ships a v0.1 or v0.2
bundle, its leaf certificate was moved from `x509CertificateChain` to `certificate` and the media type set to
v0.3, the only format the app reads; nothing signed was changed.
