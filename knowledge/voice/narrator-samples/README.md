# Narration samples: the same four lines of mythology Short 1 (`~/mytho/stories/s1.json`)

1 = hook (h1+h2), 2 = dialogue (j2+j3), 3 = climax (g1), 4 = ending (e1).

**Pick: H**, the recipe (`../RECIPE.md`): Chatterbox Multilingual V3 Hindi with `h9062` (IIT Madras, native Hindi
male, CC BY 4.0), one reference for every mood, pitch range widened 1.2x, the tightened script. It stays in one deep
voice (the current narrator jumps between 116 and 214 Hz), connects its sentences and keeps words mostly clean. On the
whole script it still drops an aspirate now and then (भूक, चलांग), so every Short needs the word check. H reads 2.96
words/s, just over the 2.9 ceiling; the recipe says how to trim that.

H's takes were recorded at temperature 0.8. The recipe's default is now 0.6, which slipped less on 12 script lines (10
wrong words against 13). It is not a cure: re-recording this ending at 0.6 garbled "एक" on both tries, so the recipe
switches a failing line between the two.

**I** (h9052) is livelier, but its pitch drifts between lines (108-148 Hz on new test lines) and it slipped more
(पहाल, शांद). **J** (pa4804) has the widest range and was word-clean on these four lines, but on 12 script lines its
pitch jumped between 94 and 166 Hz (the current narrator's fault) and it garbled more (नंधा, गबरा, फागा, विंदर); it is
also a Punjabi speaker. **G** (IndicF5) scores clearest, but may not be published.

These choices are from measurements and Whisper: nobody has listened yet. Please compare H with A by ear.

## How Rudra sounds (measured from his previews, which were only analysed)

Deep (107-142 Hz), performed (11-14 st), unhurried to brisk (2.05-2.92 words/s), few pauses (0-6 a minute), with a
weighty low end and a bright top:

| share of energy, dB | 60-250 Hz | 250-800 | 800-2500 | 2.5-5 kHz | 5-8 kHz |
|---|---|---|---|---|---|
| Rudra previews | -2.7 | -4.4 | -11.5 | -16.2 | -21.2 |
| A, current | -7.2 | -1.4 | -11.2 | -21.5 | -26.6 |
| H, recipe | -3.6 | -3.2 | -11.5 | -18.6 | -20.9 |

## Numbers

The brief's meter (`~/mytho/voice_meter.py`) on each mp3; words checked line by line with Whisper large-v3-turbo
(spellings it picks freely, like ये/ए, not counted).

| sample | what | pitch Hz | range st | words/s | pauses/min | words heard wrong |
|---|---|---|---|---|---|---|
| A | current narrator | 170 | 15.4 | 2.68 | 21 | रुक ये (रुकिए), जामंद |
| B | Chatterbox, h9052 | 142 | 15.2 | 3.04 | 3 | अनुमान ओड़ना, भूई, वीग, रहो, फर्द: disqualified |
| C | ZONOS3-Mini, h9052 | 113 | 14.8 | 2.86 | 25 | जामुंत |
| D | A voice-converted to h9062 | 117 | 11.4 | 2.77 | 23 | सूरच, जांवन्ट, बाग |
| E | Chatterbox, pa4804 | 139 | 15.3 | 3.16 | 25 | ओरना, बच्वन, फद, शरीद, इत्मी: disqualified |
| F | Chatterbox, h9062 | 124 | 12.1 | 3.02 | 27 | भून, सूरच, जाम मंद |
| G | IndicF5, h9052 (non-commercial) | 103 | 14.1 | 2.49 | 25 | none |
| **H** | **recipe, h9062 (pick)** | **116** | **13.4** | **2.96** | **13** | जाम मंद (जामवंत) |
| I | recipe, h9052 | 130 | 12.7 | 2.85 | 20 | जामवंद |
| J | recipe, pa4804 | 107 | 15.7 | 2.82 | 20 | none |
| target | | 110-140 | 13-16 | 2.6-2.9 | about 10 | none |

A-G read the original script, H-J the tightened one. The meter's word timings vary from run to run (C read 2.59
words/s and 30 pauses/min once, 2.86 and 25 another time). Its pitch tracker also jumps an octave on some frames:
Jambavan's lines (the same takes in H-J) read 25 st on it but 15 st on Praat's tracker. On the narrator's lines alone,
H reads 11.5 st on either tracker (10.2 without widening).

## Licences

| sample | model | licence | voice from |
|---|---|---|---|
| A | current Short 1: Chatterbox Multilingual V3 Hindi | MIT | AI4Bharat Rasa clips (CC BY 4.0) + Punjabi male (IIT Madras, CC BY 4.0) |
| B, E, F, H, I, J | Chatterbox Multilingual V3 Hindi (ResembleAI) | MIT, inaudible watermark | IIT Madras Indic TTS clips h9052 (B, I), pa4804 (E, J), h9062 (F, H), all CC BY 4.0 (© 2016 TTS Consortium, TDIL, MeitY; IIT Madras); dialogue in H-J: pa3629, same set |
| C | ZONOS3-Mini (Zyphra) | Apache-2.0 (weights), MIT (runtime) | h9052 (CC BY 4.0), speaker embedding only |
| D | Chatterbox voice conversion of A | MIT | converted into h9062 (CC BY 4.0) |
| G | IndicF5 (AI4Bharat) | **non-commercial, do not publish** (see below) | h9052 (CC BY 4.0) |

**IndicF5** is labelled MIT, but its `vocab.txt` (2545 entries, 1295 of them pinyin syllables, the first 1700 in the
order of F5-TTS base) shows it was fine-tuned from the F5-TTS base model, which is CC BY-NC. So its sample is only for
comparison; its weights are deleted.

H also uses Praat's pitch manipulation (parselmouth, GPL tool; its output carries no licence).

Rudra's previews were only measured. No clip of his, or of anyone else without a dataset licence, was used as a
reference or cloned.

## Checked but not sampled

- **Higgs TTS 3** (Boson): the licence's Creator Use Grant allows monetised videos if "Boson AI's Higgs Audio" is
  credited prominently. Not possible locally (4B model, about 8 GB). The free Space asks for 180 s of GPU quota in
  one call and failed with a worker error on the first try, which left too little quota for a retry.
- **Indic Parler-TTS**: Apache-2.0, but the download is gated and the official Space is paused. The ungated mirrors
  are 3.75 GB, too big for the free disk (10 GB must stay free).
- **Indic-Speak** (Bodhan AI): Indic Open Model License 1.0, commercial use allowed with "Built with Indic-Speak from
  Bodhan AI / AI4Bharat". A 3B Llama model, 2.4 GB quantised: too slow on this CPU for 40 lines.
- **ZONOS3-Small**: Apache-2.0, released 22 Dec, but 61B parameters (3.9B active): GPU server only.
- **VoiceStudio** (re-checked): its new engines have no Hindi (MOSS-TTS-Nano, dots.tts, Confucius4), are too big
  (MOSS-TTS v1.5), or were already tried (Supertonic). Its default voice weights are non-commercial.

## How the numbers were made

Lines are joined with 0.22 s gaps, under the meter's 0.25 s pause threshold. "Scores clearest" refers to a Hindi
forced aligner's mean letter log-probability (nearer 0 is clearer). Scripts: `~/narrator/kit/`.
