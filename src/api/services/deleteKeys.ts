import { hash, verify } from '@node-rs/argon2'
import { Effect } from 'effect'
import * as v from 'valibot'

const HashDeleteKeyInput = v.pipe(v.object({ key: v.string() }), v.readonly())

/**
 * Hashes a delete key, to store it in place of the key: the writer chooses it, and it may be a
 * password used elsewhere. Argon2id with the defaults of @node-rs/argon2, which are what OWASP
 * recommends (Password Storage Cheat Sheet: 19 MiB of memory, 2 passes, 1 lane), and a random
 * salt. The answer is a PHC string: the algorithm, the parameters, the salt and the hash, all
 * that verifyDeleteKey needs, so a hash stored now still verifies if the parameters are raised.
 *
 * ```mermaid
 * flowchart LR
 *   K[delete key] --> A[Argon2id]
 *   S[random salt] --> A
 *   A --> H["$argon2id$v=19$m=19456,t=2,p=1$salt$hash (Comment.deleteKeyHash)"]
 * ```
 *
 * @param input.key - The delete key, as typed
 * @returns An Effect of the PHC string of the hash
 */
export function hashDeleteKey(input: v.InferOutput<typeof HashDeleteKeyInput>) {
  return Effect.promise(() => hash(input.key))
}

const VerifyDeleteKeyInput = v.pipe(v.object({ key: v.string(), hash: v.string() }), v.readonly())

/**
 * Whether a delete key is the one a stored hash was made from: hashes it again with the
 * parameters and the salt the PHC string holds, and compares the two in constant time.
 *
 * ```mermaid
 * flowchart LR
 *   H["PHC string (Comment.deleteKeyHash)"] --> P[parameters and salt]
 *   K[delete key typed] --> A[Argon2id]
 *   P --> A
 *   A --> C{same as the hash?}
 * ```
 *
 * @param input.key - The delete key typed to delete the comment
 * @param input.hash - The hash stored with the comment, as hashDeleteKey wrote it
 * @returns An Effect of true when the key is the one the hash was made from
 */
export function verifyDeleteKey(input: v.InferOutput<typeof VerifyDeleteKeyInput>) {
  return Effect.promise(() => verify(input.hash, input.key))
}
