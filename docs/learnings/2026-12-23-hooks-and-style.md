# Hooks and style: what two reels taught us (23 December 2026)

We studied two Instagram reels frame by frame: [one](https://www.instagram.com/reel/DhR9k5mBLMh/) on running a YouTube
channel with Claude (for its animation and sound), [one](https://www.instagram.com/reel/Dgv6I7KR4gw/) on "open and close
loops" (for how it holds people). We took techniques, never their footage, characters, fonts, wording or sounds.

## What the animation reel teaches
- **One stage, no cuts.** A single object at a time in the middle, pushed or flipped away by the next; captions on top,
  a fixed anchor at the bottom so the eye never has to search.
- **An actor acts out every sentence.** It types, carries, stacks, inspects. It is readable on mute and never still.
- **Captions word by word:** current word bright, earlier words dim, one marked keyword per phrase.
- **Ease-out numbers:** a counter covers most of its travel in the first third, so the final value lands on the word.
- **Sound is the motion, not decoration.** No music at all; one soft swish per placed item, whooshes when the object
  changes, and low thumps only on the few big beats. Silence where nothing moves.

## What the loop reel teaches
Every sentence answers one question and opens the next; the main answer comes late. We made it a rule a script can fail:
beat 1 opens the main question; each middle beat answers something and opens the next; side questions wait at most 3 beats;
the main question is answered after 60 % of the words; nothing raised is left unanswered (the reel leaves one open: we will
not). The checker is [`Motion_as_kit/analysis/loopcheck.py`](../../Motion_as_kit/analysis/loopcheck.py):

```text
closes=            | opens=how       | How do you send a file to your laptop with no internet?
closes=how~        | opens=which app | You only need your Wi-Fi and one free app.
...
closes=the catch,how | opens=        | The catch: both devices need the same network.
```

## New: a "kinetic" Short style
[`Motion_as_kit/KINETIC.md`](../../Motion_as_kit/KINETIC.md) and
[`_kinetic.ts`](../../Motion_as_kit/app/src/scenes/_kinetic.ts): our own hex-nut helper on a workbench, one card per spoken
line, push transitions, marker captions, a seamless loop. Its 27 s LocalSend sample
([source](../../Motion_as_kit/episodes/0000-kinetic-sample-short/)) is checked frame by frame in stills and its sound mix
passes the factory's audio gates; the full render waits behind the factory's own queue, and it is **not** uploaded.

## The YouTube skill
We installed the MIT-licensed [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) (commit
`a2feb2104981`, local Python only, reviewed) and built a strategist agent on top of it that reads each channel's own voice
notes and numbers and never publishes. Its hook scorer helps to compare one writer's own options, but it is not a pass
mark: twelve real openings of ours scored 27-45 ("weak"), our best video's included, and it only reads English.

## What changes in the two channels
Proposed to the two factories' builders (they own their runbooks):
- **Tool Man:** the loop chain as a check on every piece, five hooks compared with the scorer (advisory), and the kinetic
  style for about one Short in three.
- **Legacy Storia** (our Hindi heroes and stories channel): the loop chain and the five-hook comparison; its story style
  stays.

The first audit with the agent also suggested: check search demand before spending on title scores (Tool Man), and open a
hero Short on the hero in action rather than a title card (Legacy).

## Numbers on the day
- **Tool Man** (Studio Reach, first 24-48 h, read 23 Dec): 6 videos, median 58 views, 454 impressions, 3.2 % CTR, 61 % of
  views from search; 6 Shorts, median 366 views, the Shorts feed the main source in all six (best: 943).
- **Legacy Storia** (first 12-15 h, 2 Shorts): 833 and 265 views; **stayed to watch** 53.5 % and 56.8 % (70 % is good).
  Almost half swipe at the start, which is what the hook and loop rules target.

## What we still don't know
- Whether loop chains or the kinetic style actually keep viewers longer: no video made with them has been published yet.
  Both enter the playbook as hypotheses (compare 3 against 3).
- Why the two reels performed: we have no retention data for them, and one of them asks for comments to send links.
- Tool Man has no retention curves yet; its numbers are views, impressions and click-through from a very small channel.
