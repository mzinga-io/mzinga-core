import '@testing-library/jest-dom'
import { TextDecoder, TextEncoder } from 'util'

// jsdom doesn't provide TextEncoder/TextDecoder, which React Router uses when it loads
if (typeof globalThis.TextEncoder === 'undefined') globalThis.TextEncoder = TextEncoder
if (typeof globalThis.TextDecoder === 'undefined') globalThis.TextDecoder = TextDecoder
