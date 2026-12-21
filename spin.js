/** Shared by the dial preview and the host. Angles are in degrees, time is in ms.
 * Ten seconds of active turning are free. After that, each second of movement
 * allows another 60 degrees. A short pause cannot save up a large jump.
 * Half a minute idle gives back five free seconds, a minute restores all ten.
 * Each peer measures its own clock. The host never trusts a client timestamp.
 */
export const heading = (degrees) => ((degrees % 360) + 360) % 360

const burst = 10_000
const partialRest = 30_000
const fullRest = 60_000
const slowRate = 60 / 1000
const delta = (from, to) => heading(to - from + 180) - 180

export class SpinLimiter {
  constructor(followPointer = true) {
    this.followPointer = followPointer
    this.last = -Infinity
    this.remaining = burst
    this.slow = false
    this.previous = null
    this.credit = 0
  }

  turn(current, desired, now = performance.now()) {
    if (!Number.isFinite(current) || !Number.isFinite(desired) || !Number.isFinite(now)) return current
    const elapsed = Math.max(0, now - this.last)
    if (elapsed >= fullRest) this.remaining = burst
    else if (elapsed >= partialRest) this.remaining = Math.max(burst / 2, this.remaining)
    else this.remaining = Math.max(0, this.remaining - Math.min(elapsed, 500))

    const previous = this.previous
    this.previous = desired
    this.last = now
    const wasSlow = this.slow
    this.slow = !this.remaining
    if (!this.slow) {
      this.credit = 0
      return heading(desired)
    }

    // During a continuous spin the finger can lap the miniature. Use the
    // direction of successive finger positions to avoid reversing on a lap.
    const arc = delta(current, desired)
    const input = this.followPointer && wasSlow && elapsed < 300 && previous !== null ? delta(previous, desired) : arc
    // Tiny host-side allowance for network jitter, capped at 1/4 second.
    const allowance = Math.min(250 * slowRate, elapsed * slowRate + this.credit)
    const applied = Math.min(allowance, Math.abs(input))
    if (!this.followPointer) this.credit = allowance - applied
    return heading(current + Math.sign(input) * applied)
  }
}
