# Security and privacy

For a sensitive report, use **Security → Report a vulnerability** if the repository has private reporting enabled. Otherwise ask the maintainer, klondike0x, for a private channel without disclosing the issue publicly. Include the build, OS, expected boundary and a minimal example using invented data. Never attach a real library, history database, session descriptor or token.

## Local data

RosenZu stores SQLite files locally. They are unencrypted. The local history database retains snapshots, activity and copies in Trash even after the original is removed. Removing a Trash entry does not erase older snapshots. A portable build also writes to the current Windows user profile.

## Agent access

Sharing a snapshot is optional. The built-in MCP server (`rosenzu.exe --mcp`) connects over loopback while access is enabled. Programs running under the same Windows account may be able to read the session descriptor. Only enable access on a trusted device. A connected AI client can transmit shared content to its own provider. Closing access prevents new requests and cannot recall data already read.

Review proposals before applying them. Use a separate backup for important projects. [MCP instructions](MCP.md)
