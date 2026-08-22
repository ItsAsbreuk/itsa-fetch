#version 1.4.4
Fixed a request that dies without a response leaving its promise pending forever.

When the transport reached readyState 4 with status 0 - a dead connection: server closed
it, connection reset, DNS or TLS failure - io-base marked the xhr aborted and called
xhr.abort(), but never settled the promise. The request timeout had already been cleared,
and the abort() suppressed the `error` event that would have reached xhr.onerror, so
nothing could ever resolve or reject it. Every `then`, `catch` and `finally` attached to
that promise stayed unrun for the lifetime of the page.

Such a request now rejects with "XHR Error", the same reason xhr.onerror uses for a
transport failure. Deliberately NOT "Request aborted": that reason belongs to a
caller-initiated promise.abort(), and consumers need to distinguish "I cancelled this"
from "the connection died" - the former is routine, the latter warrants recovery.

#version 1.3.0
Added functionality for automatic retry on connection-lost

#version 1.2.6
Added polyfill for Date,now() to support IE9-

#version 1.0.4

Prevented chunks to be transfered when aborted in early stage

#version 1.0.3

Rejected promises don't re-throw an error

#version 1.0.2

Added `io.supportXHR2`

#version 1.0.0

Moved `io` into `fetch.io`