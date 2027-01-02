---
title: "Diffie-Hellman Explained Simply: Share a Secret in Public"
description: "Diffie-Hellman key exchange lets two strangers agree on a secret key while everyone listens. See it with paint, try small numbers, then make real X25519 keys."
date: 2027-01-02
last_modified_at: 2027-01-02
keywords: [Diffie-Hellman key exchange, Diffie-Hellman explained, how does Diffie-Hellman work, discrete logarithm problem, elliptic curve Diffie-Hellman, man in the middle attack, forward secrecy, post-quantum key exchange]
categories: cryptography security algorithms
image: "/img/og-diffie-hellman.png"
math: true
related: ["/blog_posts/p-vs-np-explained-simply.html", "/blog_posts/bloom_filters.html", "/blog_posts/textgrain-watermark-explained.html"]
faq:
  - q: "Is Diffie-Hellman an encryption algorithm?"
    a: "No. Diffie-Hellman is a key exchange: it gives two people the same secret number without sending that number. It does not hide a message by itself. The shared secret is passed through a key derivation function such as HKDF, and the resulting key is used by an encryption algorithm such as AES-GCM or ChaCha20-Poly1305, which does the actual locking."
  - q: "What is the difference between Diffie-Hellman and RSA?"
    a: "Diffie-Hellman lets two sides build a shared secret together, and its safety rests on discrete logarithms. RSA lets anyone encrypt to, or check signatures from, the owner of a key pair, and its safety rests on factoring large numbers. In TLS 1.3, RSA is no longer used to transport keys: Diffie-Hellman agrees on the key, and RSA or an elliptic-curve signature proves who you are talking to."
  - q: "Does Diffie-Hellman use prime numbers?"
    a: "Yes. The original version does arithmetic modulo a large prime p, usually 2,048 bits or longer. The elliptic-curve version also uses a prime, but a much smaller one: Curve25519 is named after its prime, 2^255 - 19. The prime is public in both cases. What must stay private is each person's randomly chosen secret exponent or scalar."
  - q: "Can the same Diffie-Hellman key be reused?"
    a: "It can, but short-lived keys are safer. With a fixed key, anyone who steals it later can recompute the secrets of every recorded conversation that used it. Using a new key pair per session and deleting it afterwards gives forward secrecy, which is why it is called ephemeral Diffie-Hellman (DHE or ECDHE). TLS 1.3 dropped the fixed-key Diffie-Hellman cipher suites."
  - q: "Is Diffie-Hellman still safe to use in 2027?"
    a: "Yes against today's computers, if it uses modern parameters such as X25519 or a prime of at least 2,048 bits, and the other side is authenticated. It is not safe against a future large quantum computer, which could run Shor's algorithm. That is why browsers and OpenSSH now combine X25519 with ML-KEM, a post-quantum method, so a recorded session stays protected."
---

# Diffie-Hellman Explained Simply: How to Share a Secret in Public

> **In short:** Diffie-Hellman key exchange lets two people create the same secret key while everyone listens. Each keeps a private number, sends a scrambled version, and combines the other's version with their own. Both get the same result. A listener would have to undo the scrambling, which would take billions of years at real key sizes.

<link rel="stylesheet" href="/blog_posts/experiments/diffie-hellman/dh-post.css">

Every time you see the padlock in your browser, your device has just agreed on a secret with a computer it may never have met, over a line anyone could be tapping. **Alice** and **Bob** want that secret. **Eve** hears everything they say. Watch them do it with paint first.

<figure class="hv bleed hero" data-hv="hero">
<div class="hv-canvas"><p class="hv-fallback">Figure: Diffie-Hellman with paint. Alice, Bob and the eavesdropper Eve all have the same public color, yellow. Alice picks a secret color and Bob picks another. Each mixes their secret into yellow and sends the mix in the open, so Eve has a copy of both mixes. Alice adds her secret to Bob's mix, and Bob adds his to Alice's mix. Both now hold yellow + Alice's secret + Bob's secret, the same color. Eve can only pour the two mixes together, which contains a double dose of yellow and gives a different color.</p></div>
<figcaption><strong>Both pots end up with the same three colors, so they match.</strong> Paint is an analogy: it assumes nobody can un-mix a color. The colors are computed from a simple mixing model, not painted in by hand.</figcaption>
</figure>

## How does Diffie-Hellman work, step by step?

<figure class="hv bleed story" data-hv="story">
<div class="hv-canvas"><p class="hv-fallback">Figure: a scroll-driven tour of one exchange with small numbers. 1, everyone knows g = 5 and p = 23. 2, Alice picks the secret a = 6 and Bob picks b = 15. 3, Alice computes 5^6 mod 23 = 8 and Bob computes 5^15 mod 23 = 19. 4, they send 8 and 19 in the open and Eve copies both. 5, Alice computes 19^6 mod 23 = 2 and Bob computes 8^15 mod 23 = 2, the same secret. 6, Eve multiplies 8 × 19 mod 23 and gets 14, which is wrong.</p></div>
<ol class="story-steps">
<li><div class="story-card"><h3>Agree on two public numbers</h3><p>Alice and Bob settle on <b>5</b> and <b>23</b>, out loud. This is the yellow paint.</p><span class="real">Real names: the <b>generator</b> g and the <b>prime modulus</b> p. "mod 23" means: divide by 23 and keep the remainder.</span></div></li>
<li><div class="story-card"><h3>Pick a secret each</h3><p>Alice thinks of <b>6</b>. Bob thinks of <b>15</b>. They tell nobody, not even each other.</p><span class="real">Real name: <b>private keys</b>, a and b. In practice they are huge random numbers.</span></div></li>
<li><div class="story-card"><h3>Scramble it</h3><p>Alice multiplies 5 by itself 6 times and keeps the remainder by 23: <b>8</b>. Bob does it 15 times: <b>19</b>.</p><span class="real">Real name: <b>public keys</b>, A = g<sup>a</sup> mod p and B = g<sup>b</sup> mod p.</span></div></li>
<li><div class="story-card"><h3>Swap in the open</h3><p>They shout 8 and 19 across the room. Eve writes both down.</p><span class="real">Eve now knows 5, 23, 8 and 19. She does not know 6 or 15.</span></div></li>
<li><div class="story-card"><h3>Mix in your own secret</h3><p>Alice takes Bob's 19 and multiplies it by itself 6 times. Bob does the same with 8, 15 times. Both land on <b>2</b>.</p><span class="real">Why: (g<sup>b</sup>)<sup>a</sup> = (g<sup>a</sup>)<sup>b</sup> = g<sup>ab</sup>. The order of the exponents does not matter.</span></div></li>
<li><div class="story-card"><h3>Eve is stuck</h3><p>Eve tries the obvious thing, 8 × 19, and gets <b>14</b>. Wrong key.</p><span class="real">Multiplying gives g<sup>a+b</sup>. Eve needs g<sup>ab</sup>, and for that she needs a or b.</span></div></li>
</ol>
<figcaption><strong>Two private numbers, two public ones, one shared secret that was never sent.</strong> Scroll to move through the exchange. Every value is computed live with p = 23 and g = 5.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: the math of the exchange, and what each number is called</summary>

**Diffie-Hellman key exchange** is a method for two parties to establish a shared secret over a channel that anyone can read. Whitfield Diffie and Martin Hellman published it in November 1976 in ["New Directions in Cryptography"](https://ee.stanford.edu/~hellman/publications/24.pdf). Before that, two people who wanted to talk privately had to meet, or trust a courier, to share a key first.

The public parameters are a large prime $p$ and a generator $g$. Alice picks a random private number $a$ and Bob picks $b$. They send each other:

$$A = g^a \bmod p \qquad B = g^b \bmod p$$

Each raises the number they received to their own private power, and both reach the same value $K$:

$$K = B^a \equiv (g^b)^a \equiv g^{ab} \equiv (g^a)^b \equiv A^b \pmod p$$

| Value | Small example | Who knows it |
|---|---|---|
| Prime p | 23 | Everyone |
| Generator g | 5 | Everyone |
| Alice's private key a | 6 | Alice only |
| Bob's private key b | 15 | Bob only |
| Alice's public key A = 5⁶ mod 23 | 8 | Everyone |
| Bob's public key B = 5¹⁵ mod 23 | 19 | Everyone |
| Shared secret K = 5⁹⁰ mod 23 | 2 | Alice and Bob |

Eve can multiply the two public keys, but that adds the exponents instead of multiplying them: $8 \times 19 = g^{a+b}$, which is 14 modulo 23, not 2. Computing $g^{ab}$ from $g$, $g^a$ and $g^b$ is called the **computational Diffie-Hellman problem**. The best known way to solve it in well-chosen groups is to recover one of the private keys.

The paint picture has the same structure. Alice and Bob end with one part public color and one part of each secret. Eve, mixing the two public mixes, gets two parts of the public color.

</details>

## Why can't Eve work backwards from the public number?

<figure class="hv" data-hv="ring">
<div class="hv-canvas"><p class="hv-fallback">Figure: a ring of the numbers 1 to 22 with a slider for x from 1 to 22. Each step multiplies by 5 and keeps the remainder by 23. The path visits 5, 2, 10, 4, 20, 8, 17, 16, 11, 9, 22, 18, 21, 13, 19, 3, 15, 6, 7, 12, 14 and 1: every number exactly once, in an order that looks random. Ordinary 5^x always grows, so it is easy to undo; 5^x mod 23 jumps around, so the result gives no hint about x.</p></div>
<figcaption><strong>Ordinary powers climb. Powers on a ring jump around.</strong> Going forward is easy; seeing 8 tells you nothing about how many hops it took. Real powers of 5 modulo 23.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: the discrete logarithm problem</summary>

A **one-way function** is easy to compute and hard to undo. In Diffie-Hellman the easy direction is $x \mapsto g^x \bmod p$. The hard direction, finding $x$ from $g^x \bmod p$, is the **discrete logarithm problem**.

With ordinary numbers, undoing a power is simple. If $5^x = 15{,}625$, you can guess, see whether you are too high or too low, and close in on $x = 6$. Taking the remainder destroys that hint: $5^6 \bmod 23 = 8$ while $5^7 \bmod 23 = 17$ and $5^{16} \bmod 23 = 3$. Close results do not mean close exponents.

The number 5 is a **generator** modulo 23 (also called a primitive root): its powers hit all 22 non-zero remainders before repeating. That matters, because a base whose powers cycled through only a few values would leave Eve only a few secrets to try.

Nobody has proved that discrete logarithms are hard. It is a belief backed by decades of failed attempts. Checking a guess is quick while finding it seems slow, which is exactly the gap behind [P vs NP](/blog_posts/p-vs-np-explained-simply.html): if P = NP, Eve could in principle compute discrete logarithms efficiently.

</details>

## Can you break it? Play Eve

<figure class="hv bleed" data-hv="eve">
<div class="hv-canvas"><p class="hv-fallback">Figure: a two-round game. Round 1: the reader is Eve, sees Alice's public number (for example 11) and taps exponents from 1 to 22 until 5^x mod 23 matches; for 11 the answer is x = 9. With 22 possible secrets this takes seconds. Round 2: the reader's own device tries every possible secret for primes of 16, 18, 20, 22, 24 and 26 bits, with measured times. Each extra 2 bits makes the search about 4 times longer, and the figure extrapolates the measured speed to 64-bit and 128-bit primes.</p></div>
<figcaption><strong>Small numbers fall in seconds; each extra bit doubles the work.</strong> The times in round 2 are measured live on your device. The 64-bit and 128-bit figures are extrapolated from them.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: why the size of the prime matters</summary>

Trying every exponent is called **brute force**. A 16-bit prime leaves about 65,000 candidates and a 26-bit prime about 67 million, which a laptop still clears quickly. Every added bit doubles the count, so a 128-bit prime would need about $2^{128} \approx 3.4 \times 10^{38}$ tries.

Meanwhile Alice's work barely grows. She does not multiply by $g$ one step at a time. She uses **square-and-multiply**: square the running result for every bit of the exponent, and multiply by the base when that bit is 1. For a 2,048-bit exponent that is at most 4,094 multiplications. That lopsided cost, a few thousand steps for Alice against an astronomical number for Eve, is the whole trick.

The random number matters as much as the prime. If a private key comes from a predictable generator, Eve can skip the math and guess the key. Real software takes private keys from the operating system's secure random source.

</details>

## How big do Diffie-Hellman keys need to be?

<figure class="hv" data-hv="size">
<div class="hv-canvas"><p class="hv-fallback">Figure: a chart of work on a log scale against key size from 128 to 4,096 bits. Alice needs at most 2 × (n − 1) multiplications: 4,094 at 2,048 bits. Against ordinary primes, Eve's best known method, the number field sieve, needs roughly 2^64 operations at 512 bits, 2^87 at 1,024, 2^117 at 2,048 and 2^139 at 3,072. Against elliptic curves, Eve's best general method, Pollard rho, needs about 2^(n/2): 2^128 at only 256 bits.</p></div>
<figcaption><strong>A 256-bit curve beats a 2,048-bit prime.</strong> Illustrative: the sieve line is the standard formula with its unknown term set to zero, so trust the shape more than the exact exponent.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: key sizes, records and the Logjam attack</summary>

Eve has better tools than brute force. Against ordinary primes the best known method is the **number field sieve**, whose cost is usually written as:

$$L_p\left[\tfrac13, 1.923\right] = e^{(1.923 + o(1))(\ln p)^{1/3}(\ln \ln p)^{2/3}}$$

It grows much more slowly than brute force, so primes must be long to compensate. With the $o(1)$ term set to zero, a 2,048-bit prime costs roughly $2^{117}$ operations. At a billion billion operations per second, that is about 5 billion years. No such shortcut is known for well-chosen elliptic curves, where the best general attack (Pollard's rho) takes about the square root of the group size.

| Target strength | Ordinary Diffie-Hellman | Elliptic curve |
|---|---|---|
| About 112 bits | 2,048-bit prime | 224-bit |
| About 128 bits | 3,072-bit prime | 256-bit (X25519, P-256) |
| About 256 bits | 15,360-bit prime | 512-bit |

These equivalences come from NIST's key-management guidance, [SP 800-57 Part 1](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final).

**The public record** for a discrete logarithm modulo a prime that I could find is a 795-bit prime, solved in 2019 by Boudot, Gaudry, Guillevic, Heninger, Thomé and Zimmermann. It took about [3,200 core-years](https://eprint.iacr.org/2020/697).

**Small primes have been broken in practice.** In 2015 the [Logjam](https://weakdh.org/) researchers showed that an attacker in the middle could push some TLS connections down to 512-bit "export-grade" Diffie-Hellman and then break them. At disclosure, 8.4% of the top million HTTPS domains were vulnerable. The most expensive part of the attack depends only on the prime, and many servers shared the same few primes. The team estimated that breaking a single common 1,024-bit prime, plausible for a nation-state, would allow eavesdropping on about 18% of the top million HTTPS domains. Their advice was to use 2,048 bits or more, or move to elliptic curves.

</details>

## Does Diffie-Hellman stop a man-in-the-middle attack?

<figure class="hv" data-hv="mitm">
<div class="hv-canvas"><p class="hv-fallback">Figure: Mallory sits between Alice (secret 6, public 8) and Bob (secret 15, public 19) with a secret of 13. Without signatures, Mallory intercepts 8 and 19 and sends each of them 5^13 mod 23 = 21 instead. Alice computes 21^6 mod 23 = 18 and Bob computes 21^15 mod 23 = 7. Mallory can compute both 18 and 7, so Mallory reads and re-encrypts everything unnoticed. With signatures, Mallory's 21 carries no valid signature from Bob or Alice, so both hang up and no key is made.</p></div>
<figcaption><strong>No: on its own, Diffie-Hellman never tells you who you are talking to.</strong> Add signatures and the attack fails. The numbers are real, with p = 23; the signatures are drawn, not computed.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: authentication, signatures and certificates</summary>

Plain Diffie-Hellman protects against someone who only **listens** (a passive attacker, Eve). It does not protect against someone who can **change** messages (an active attacker, usually called Mallory). Mallory runs one exchange with Alice and another with Bob. Each side has a perfectly good secret, shared with the wrong person.

The fix is **authentication**: proof of whose public number you received.

- **Websites** sign the handshake with a long-term private key. A **certificate**, issued by an authority your browser trusts, ties the matching public key to the domain name.
- **SSH** servers also sign the exchange. Your client remembers the server's key after the first connection, which is why it warns you when that key changes.
- **Messaging apps** such as Signal let two people compare a safety number in person or over a call.

So a secure connection needs two different ideas: a key exchange to create a secret, and a signature (or a key you already trust) to prove who is on the other end.

</details>

## What is elliptic-curve Diffie-Hellman (ECDH)?

<figure class="hv" data-hv="curve">
<div class="hv-canvas"><p class="hv-fallback">Figure: the 18 points of the small curve y² = x³ + 2x + 2 modulo 17, starting from G = (5, 1), with sliders for both secrets. With a = 3 and b = 7, Alice sends 3G = (10, 6) and Bob sends 7G = (0, 6). Alice computes 3 × (7G) and Bob computes 7 × (3G); both reach 21G = 2G = (6, 3), because the points repeat every 19 steps.</p></div>
<figcaption><strong>Same dance, different floor: hop between points instead of multiplying numbers.</strong> Real point arithmetic on a toy curve with 18 points plus a "zero" point. Curve25519 has about 2<sup>252</sup> usable points.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: curves, X25519 and why keys got smaller</summary>

**Elliptic-curve Diffie-Hellman (ECDH)** replaces "multiply by $g$ modulo $p$" with "add the point $G$ on a curve". Alice picks a secret number $a$ and sends the point $aG$. Bob sends $bG$. Both compute $abG$:

$$a(bG) = b(aG) = abG$$

Recovering $a$ from $G$ and $aG$ is the **elliptic-curve discrete logarithm problem**. Adding points follows a fixed geometric rule, and the results scatter around the curve as unpredictably as powers do around the ring.

The gain is size. An X25519 public key is **32 bytes**; a 3,072-bit Diffie-Hellman public key of similar strength is 384 bytes, twelve times larger. Smaller numbers also mean faster arithmetic.

**X25519** is the most widely recognised modern version. It uses Daniel J. Bernstein's Curve25519, defined over the prime $2^{255} - 19$, and is specified in [RFC 7748](https://www.rfc-editor.org/rfc/rfc7748.html). The other common choice is the NIST curve P-256. Victor Miller and Neal Koblitz independently proposed elliptic-curve cryptography in 1985.

</details>

## How do Diffie-Hellman, RSA, AES and hashing fit together?

<figure class="hv bleed" data-hv="kit">
<div class="hv-canvas"><p class="hv-fallback">Figure: the five pieces of a secure web connection; tapping one removes it and shows what breaks. 1, key exchange (X25519 + ML-KEM) agrees on a secret; without it the two sides would need a secret in advance. 2, fresh keys give forward secrecy; without them, one stolen server key opens every old recording. 3, a signature with a certificate (ECDSA or RSA) proves who is talking; without it Mallory can sit in the middle. 4, key derivation (HKDF with SHA-256) turns the raw secret into clean separate keys. 5, locked messages (AES-GCM or ChaCha20-Poly1305) hide and seal the data; without them it travels in the clear.</p></div>
<figcaption><strong>The padlock is a team of five, and each does one job.</strong> Tap a piece to remove it and see what breaks. A simplified picture of a TLS 1.3 connection with a modern browser.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: the related cryptography, piece by piece</summary>

| Tool | Job | Typical choice | Shared or public key? |
|---|---|---|---|
| Key exchange | Two sides create a shared secret | X25519, P-256, ML-KEM | Public key |
| Digital signature | Prove who sent something, unchanged | RSA, ECDSA, Ed25519 | Public key |
| Key derivation | Turn a raw secret into usable keys | HKDF | Uses the shared secret |
| Authenticated encryption | Hide data and detect tampering | AES-GCM, ChaCha20-Poly1305 | Shared key |
| Hash function | Fixed-length fingerprint of any data | SHA-256, SHA-3 | No key |

**Symmetric encryption** such as AES uses the same key to lock and unlock. It is fast, but both sides need that key first. **Public-key cryptography** solves the sharing problem but is slower and handles small values. Real systems combine them: Diffie-Hellman once at the start, AES or ChaCha20 for everything after.

**RSA versus Diffie-Hellman.** RSA rests on the difficulty of factoring, Diffie-Hellman on discrete logarithms. Older TLS versions let the browser encrypt a secret directly to the server's RSA key. That had a serious drawback: anyone who recorded the traffic and later got the server's private key could read all of it.

**Forward secrecy** fixes that. If both sides make a new Diffie-Hellman key pair for each session and delete it afterwards, there is no long-term key that unlocks old sessions. This is the "E" (ephemeral) in DHE and ECDHE. TLS 1.3 removed static RSA and static Diffie-Hellman, so all its public-key exchanges provide forward secrecy ([RFC 9846](https://www.rfc-editor.org/rfc/rfc9846.html), which replaced RFC 8446 in July 2026).

**Chat apps go further.** Signal's [Double Ratchet](https://signal.org/docs/specifications/doubleratchet/) keeps performing new Diffie-Hellman exchanges during the conversation, so keys stay fresh even if one is stolen along the way.

**Cryptographic hashes are not ordinary hashes.** The hash functions in a [Bloom filter](/blog_posts/bloom_filters.html) only need to spread values evenly. A cryptographic hash such as SHA-256 must also make it infeasible to work backwards or to find two inputs with the same output.

</details>

## Will quantum computers break Diffie-Hellman?

<figure class="hv" data-hv="hybrid">
<div class="hv-canvas"><p class="hv-fallback">Figure: two locks protect one key. Lock one is X25519 (Diffie-Hellman on a curve, 32-byte key); lock two is ML-KEM-768 (a lattice problem, 1,184-byte key). Two buttons simulate a large quantum computer breaking X25519 and a flaw being found in ML-KEM. The final key stays safe if either one is broken and is lost only if both are.</p></div>
<figcaption><strong>A big enough quantum computer would, so browsers now use two locks.</strong> The key is safe while either one holds. Tap the buttons to break them.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: Shor's algorithm, ML-KEM and the switch that is already happening</summary>

In 1994 Peter Shor showed that a large quantum computer could solve discrete logarithms and factoring efficiently. That would break Diffie-Hellman, ECDH and RSA alike. No machine that can do it is publicly known. Estimates of what it would take are falling, though: a [Google Quantum AI paper](https://quantumai.google/static/site-assets/downloads/cryptocurrency-whitepaper.pdf) from March 2026 puts a 256-bit elliptic curve within reach of a superconducting machine with fewer than 500,000 physical qubits.

The threat starts before the machine exists. Someone can record encrypted traffic today and decrypt it years later, known as **harvest now, decrypt later**. That makes key exchange more urgent to replace than signatures, which only need to hold at the moment they are checked.

The replacement is **ML-KEM**, published by NIST as [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) on August 13, 2024. It is based on a lattice problem called Module Learning with Errors, for which no efficient quantum attack is known. It is not a drop-in Diffie-Hellman. It is a **key-encapsulation mechanism**: one side sends a public key, and the other uses it to send back a wrapped secret.

Because ML-KEM is young, browsers run it **together** with X25519 and feed both secrets into the key. [RFC 10024](https://www.rfc-editor.org/info/rfc10024/) standardized this X25519MLKEM768 combination for TLS 1.3 in August 2026. Cloudflare reported that by the end of 2026, post-quantum key agreement covered about 73% of human HTTPS connections to its network, up from roughly 60% at the start of the year ([InfoQ](https://www.infoq.com/news/2026/12/cloudflare-radar-2026/)). OpenSSH has used a similar hybrid by default since [version 10.0](https://www.openssh.com/txt/release-10.0) in April 2025.

The symmetric half of the system is in better shape. Shor's algorithm does not apply to AES or SHA-256, and AES-256 is generally considered to keep a comfortable margin against known quantum attacks.

</details>

## Who invented Diffie-Hellman?

<figure class="hv" data-hv="time">
<div class="hv-canvas"><p class="hv-fallback">Figure: a tappable timeline. 1970, James Ellis at GCHQ argues secret messages without a pre-shared key are possible (classified). 1973 to 1974, Clifford Cocks and Malcolm Williamson find the equivalents of RSA and Diffie-Hellman (classified). 1976, Diffie and Hellman publish New Directions in Cryptography. 1977, RSA. 1985, elliptic curves by Miller and Koblitz. 1994, Shor's quantum algorithm. 1997, GCHQ makes its work public. 2015, Logjam. 2016, Diffie and Hellman receive the 2015 Turing Award. 2024, ML-KEM is standardized as FIPS 203. 2026, RFC 10024 standardizes hybrids for TLS 1.3.</p></div>
<figcaption><strong>It was found twice: once in secret, once in public.</strong> Tap a year for the story.</figcaption>
</figure>

<details class="hv-more" markdown="1">
<summary>Read more: Merkle, GCHQ and the name</summary>

Whitfield Diffie and Martin Hellman published the method in 1976. They built on Ralph Merkle's independent idea of public key distribution, and Hellman later argued that if names are attached to it, it should be called **Diffie-Hellman-Merkle** key exchange ([Hellman, IEEE Communications Magazine](https://www.cs.miami.edu/home/burt/manuscripts/crypto_for_intelligence/hellman.pdf)).

The British signals agency GCHQ had got there first, in secret. James Ellis proposed "non-secret encryption" in 1970, Clifford Cocks found what we now call RSA in 1973, and [Malcolm Williamson](https://www.gchq.gov.uk/person/malcolm-williamson) found what we now call Diffie-Hellman in 1974. The work stayed classified until 1997.

Diffie and Hellman received the [2015 ACM A.M. Turing Award](https://www.acm.org/media-center/2016/march/turing-award-2015), announced in March 2016.

</details>

## What does a real key exchange look like?

<figure class="hv bleed" data-hv="real">
<div class="hv-canvas"><p class="hv-fallback">Figure: a live X25519 exchange in the reader's browser. Alice and Bob each get 32 random bytes as a private key, compute 32-byte public keys and swap them, and both compute the same 32-byte shared secret. The secret goes through HKDF with SHA-256 to make an AES-GCM key, which encrypts a message the reader can type. Eve sees only the public keys and the encrypted bytes; Bob decrypts the message.</p></div>
<figcaption><strong>Same five steps as the paint, now with 255-bit numbers.</strong> Real keys, made on your device and sent nowhere. This is a teaching demo; for anything real, use a well-tested library.</figcaption>
</figure>

The toy version from the top of the page fits in a few lines of Python, including Eve's attack:

```python
p, g = 23, 5            # public: everyone may know these

a, b = 6, 15            # private: Alice's and Bob's secrets
A = pow(g, a, p)        # Alice sends this in the open
B = pow(g, b, p)        # Bob sends this in the open

print("public:", A, B)
print("shared:", pow(B, a, p), pow(A, b, p))

# Eve sees p, g, A and B. With a 5-bit prime she can just try every secret.
eve = next(x for x in range(1, p) if pow(g, x, p) == A)
print("Eve finds a =", eve, "so the key is", pow(B, eve, p))
```

Output:

```text
public: 8 19
shared: 2 2
Eve finds a = 6 so the key is 2
```

For real use, let a library handle it. With Python's [`cryptography`](https://cryptography.io/en/latest/hazmat/primitives/asymmetric/x25519/) package:

```python
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes

alice, bob = X25519PrivateKey.generate(), X25519PrivateKey.generate()

s1 = alice.exchange(bob.public_key())      # Alice: own secret + Bob's public key
s2 = bob.exchange(alice.public_key())      # Bob: own secret + Alice's public key
print(s1 == s2, len(s1), "bytes")

# Never use the raw secret as a key: run it through a key derivation function.
key = HKDF(hashes.SHA256(), 32, salt=None, info=b"demo chat v1").derive(s1)
print(len(key) * 8, "bit key")
```

Output:

```text
True 32 bytes
256 bit key
```

<details class="hv-more" markdown="1">
<summary>Read more: what still goes wrong in real code</summary>

Most real failures are not in the math. They come from how it is used:

- **No authentication.** Both samples above would happily exchange keys with Mallory. Sign the public keys, or use a complete protocol such as TLS 1.3.
- **Using the raw secret as a key.** The output is not evenly random, so pass it through a key derivation function first.
- **Weak randomness.** Python's `random` module is predictable; use a library's key generator or the `secrets` module.
- **Trusting what you receive.** A malicious public key can force a known result, such as all zeros in X25519. Good libraries reject it.
- **Leaking through timing.** If a calculation takes longer for some secrets than others, an attacker can measure it. The JavaScript in the figure above is not constant-time, which is one reason it is only a demo.

I ran both samples with Python and `cryptography` 50.0.1, and checked the figure's X25519 code against the same library.

</details>

## Sources

- Whitfield Diffie and Martin Hellman, [New Directions in Cryptography](https://ee.stanford.edu/~hellman/publications/24.pdf) (1976)
- [RFC 7748: Elliptic Curves for Security](https://www.rfc-editor.org/rfc/rfc7748.html) (X25519)
- [RFC 9846: TLS 1.3](https://www.rfc-editor.org/rfc/rfc9846.html) (July 2026) and [RFC 10024: Hybrid Key Agreement for TLS 1.3](https://www.rfc-editor.org/info/rfc10024/) (August 2026)
- [NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) (2024) and [NIST SP 800-57 Part 1](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final) (key sizes)
- Boudot et al., [Comparing the Difficulty of Factorization and Discrete Logarithm](https://eprint.iacr.org/2020/697) (2020)
- Adrian et al., [Imperfect Forward Secrecy / Logjam](https://weakdh.org/) (2015)
- GCHQ, [Malcolm Williamson](https://www.gchq.gov.uk/person/malcolm-williamson)

<script defer src="/blog_posts/experiments/diffie-hellman/dh-post.js"></script>
