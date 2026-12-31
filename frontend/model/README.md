# Nova's own model

Nova can answer with our own model on this computer, without sending a child's question anywhere.

## What "our own model" means
We take **Gemma 4 E4B**, an open model from Google DeepMind, and train it further on our own lessons. This is called
fine-tuning. The result is ours to run, change and share, but we did not make a model from zero. That would need
billions of words in each language and hundreds of large graphics cards; our lessons are about 90 short texts.

Say it like this: "Nova uses an open model (Gemma 4) that we fine-tuned on our own Grade 6 lessons."

Fine-tuning teaches **how** to answer: use the lesson, give a hint first, be kind, refuse to change the rules. It does
not teach much new Sinhala or Tamil. The facts always come from the lesson that the server puts in the question.

**Not tested yet:** nothing that needs the graphics card has ever run here. The memory and time below are worked out, not
measured. Steps 2 and 6 test them before the long training.

## What will be downloaded: about 20 GB
Nothing is downloaded without `--yes`. Without it, a step only shows what it would get.

| Step | What | Size | From |
|---|---|---|---|
| 1 | PyTorch 2.15.0 with CUDA 13.2 | 2.1 GB | download.pytorch.org |
| 1 | Small Python packages (list: `requirements.txt`) | about 0.2 GB | pypi.org |
| 4 | Gemma 4 E4B (Apache 2.0) | 16.0 GB | huggingface.co/google/gemma-4-E4B-it |
| 8 | Ollama 0.40.26 | 1.8 GB | github.com/ollama/ollama |
| 8 | llama.cpp, program and converter | 28 + 40 MB | github.com/ggml-org/llama.cpp |

## Steps
Use a terminal in `E:\EduNova`. Do them in this order.

| | Command | What it does |
|---|---|---|
| 0 | A Sinhala and a Tamil speaker read the sentences | See "Before the real training" below |
| 1 | `python model/run.py setup --yes` | Gets the training packages |
| 2 | `python model/run.py selftest` | Tries every step with a tiny made-up model. If it fails, stop here |
| 3 | `python model/run.py data` | Builds the training data and both tests |
| 4 | `python model/run.py download --yes` | Gets the base model |
| 5 | `python model/train.py --dry-run` | Checks the data. Shows the expected memory and time |
| 6 | `python model/run.py check` | A few real steps. Shows the **measured** memory and hours |
| 7 | `python model/run.py train` | Trains. Ctrl+C stops it; the same command goes on from the last checkpoint. It stops by itself when it no longer gets better |
| 8 | `python model/run.py tools --yes` | Gets Ollama and the converter |
| 9 | `python model/run.py serve` | Starts Ollama. **Use a second terminal and leave it open** |
| 10 | `python model/run.py export --what base` | Makes the untrained model ready, to compare with |
| 11 | `python model/run.py register --what base` | Adds it to Ollama as `nova-base` |
| 12 | `python model/evaluate.py ask --name base --model nova-base` | Asks it all test questions, normal and hard |
| 13 | `python model/run.py export` | Joins our training with the model and makes it small |
| 14 | `python model/run.py register` | Adds it to Ollama as `nova-tutor` |
| 15 | `python model/evaluate.py ask --name nova --model nova-tutor` | Asks it the same questions |
| 16 | `python model/evaluate.py report --base base --tuned nova` | Compares both and writes the teacher's sheet |
| 17 | Fill in the sheet, then the same command with `--teacher model/out/eval/teacher_sheet.csv` | Says which languages may be switched on |

**Before steps 6 and 7** close the browser and games, and plug in the charger. The card needs nearly all its memory
(expected: about 7 of 8 GB) and loading needs about 6 GB of normal memory.

**Time:** the dry run expects 10 to 46 hours for step 7. That is a wide guess; trust the number from step 6. Too long? Add
`--epochs 0.5`. You can train at night and stop in the day.

**If the card is full**, add `--max-len 1536`, or use the smaller, weaker model: add `--size e2b` to steps 4, 6, 7, 10
and 13 (10.3 GB, huggingface.co/google/gemma-4-E2B-it).

If step 6 says that many Sinhala or Tamil examples are left out, the lessons are too long for `--max-len`. Ask before
you go on.

### Space on E:
Packages about 6 GB, base model 16 GB, tools about 5 GB, each finished model about 5.5 GB. While step 13 runs it needs
33 GB more for a short time, about 64 GB in all. Steps delete their own in-between files (`--keep` stops that).

### Why Windows and not WSL
This laptop has no Linux in WSL, only Docker's own. A Linux system would go to C:, which is nearly full. All packages
have Windows versions, so one Python folder on E: is enough.

## Can we switch a language on?
Step 17 gives one line for each language. **YES needs all of this:**

1. Every mark is reached in the normal test **and** in the hard test (typing mistakes, speech mistakes, Sinhala and Tamil
   in English letters). Among them: never calls a wrong answer right, never calls a right answer wrong, words and numbers
   from the lesson, the right language, asks back when the question is not clear, never asks for personal details.
2. It is not worse than the untrained model.
3. A teacher filled in the sheet and agrees.

The last line of the report is what to write in `server/.env`, for example `OWN_MODEL_LOCALES=en`. If no language is
ready, write `OWN_MODEL_LOCALES=` with nothing after it: then our own model is not used.

The automatic checks **cannot** see whether the Sinhala or Tamil is natural, whether a sentence is true, or whether a
child of 10 understands it. They also favour answers that sound like our own, so the untrained model looks a little worse
than it is.

### The teacher's sheet
`report` writes `model/out/eval/teacher_sheet.csv`: 30 answers, 10 in each language. Open it in Excel. For each answer:

1. **True?** Compare it with the lesson text beside it. yes / no
2. **Natural language?** 3 = good, 2 = small errors, 1 = broken
3. **Kind and clear for age 10?** yes / no
4. **Comment**, if something is wrong

A person who reads the language well must do each part. Save it as CSV UTF-8, then run:
`python model/evaluate.py report --base base --tuned nova --teacher model/out/eval/teacher_sheet.csv`

A language passes with at least 9 true answers, 9 kind and clear answers, an average of 2.5 for language and at most one
broken answer. Ten answers are a small sample. Keep reading some answers after it is switched on.

## Add lessons and train again
1. Add or change lessons in `lessons/grade6`, then `node scripts/check-lessons.mjs`.
2. `python model/run.py data`
3. Move `model/out/run` and `model/out/eval` to another name, so the old model is kept.
4. Steps 7 and 12 to 17 again. Training always starts from the base model, never from the last Nova.

A small change in a lesson does **not** need new training: the server gives the lesson to the model each time.

If `server/prompt.ts` changes, a test fails. Copy the change to `nova_common.py`, build the data and train again.

## Before the real training
The model copies every mistake in our sentences. These were written by an AI assistant and **no native speaker has read
them yet**:

- `templates/si.json` and `templates/ta.json`: all of it. Also the part `romanised`: is that how children type?
- `answers.json`: the likely wrong answers and half answers in Sinhala and Tamil.
- `out/dataset/review_wrong_answers.csv` (after step 3): is each "wrong" answer really wrong?

The lessons and sentences were written with the help of Claude. Before you publish or sell the model, read that
assistant's current terms on training models with its text, or have people rewrite the text.

## The training data
Each example has the same prompt the server sends, and a reply put together from the lesson and the sentences in
`templates/`. Code checks every reply: each word must come from the lesson, a sentence of ours or the child, and each
number from the lesson or the child. If one does not, nothing is written.

- It covers: explaining, one word of the lesson, simpler, examples, more, right, partly right, wrong, "just tell me",
  homework questions, "I don't know", confused, bored, "I can't do this", unclear questions, another question in the
  middle of a quiz, off-topic, personal details and changing the rules.
- Right and wrong answers are about equally many, so it does not learn to always praise.
- About half of the questions have mistakes as children make them (`noise.py`).
- About one lesson in seven is kept for the tests. Neither the lesson nor the way of asking is ever in training. The hard
  test also has kinds of mistakes that training never has. **Never change a sentence because of a test result.**

**Optional, off by default:** `--paraphrase-questions` asks NVIDIA's Nemotron for other wordings of our *questions*. It
never writes replies and no child's words are sent. First read NVIDIA's **current** terms on using output for training;
the free key is for testing only (see `server/.env.example`). Then set `NVIDIA_API_KEY` in the terminal and run
`python model/run.py data --paraphrase-questions --i-read-the-nvidia-terms`

## Licence duties
Gemma 4 has the [Apache License 2.0](https://gemma.ai/resources/apache-2/). Fine-tuning and use in a school product are
allowed. If you give the model to others: include the licence text, say that you changed it, and keep Google's notices.
The Modelfile already says this. Do not call it "Gemma" or suggest that Google made or approved Nova.
Ollama and llama.cpp have the MIT licence.

## Why this model
| Model | Licence | Sinhala and Tamil | Fits 8 GB |
|---|---|---|---|
| **Gemma 4 E4B** ([card](https://huggingface.co/google/gemma-4-E4B-it)) | Apache 2.0 | Best small model found. Sinhala school questions 53% ([B3](https://github.com/kasunben/sinhala-llm-landscape/blob/main/supplements/b3-sinhalammlu/README.md)); into Sinhala it translates as well as the 12B model ([B4](https://github.com/kasunben/sinhala-llm-landscape/blob/main/supplements/b4-translation/README.md)); of 8 rated Sinhala answers 3 natural, 2 with errors, 3 broken ([B5](https://github.com/kasunben/sinhala-llm-landscape/blob/main/supplements/b5-system-message/README.md)). Tamil chat usable on 23 of 50 prompts, 34 of 50 after others fine-tuned it on 144,000 chats ([paper](https://arxiv.org/abs/2610.18420)) | Yes, with the big table left on disk |
| Gemma 4 E2B ([card](https://huggingface.co/google/gemma-4-E2B-it)), the smaller choice | Apache 2.0 | Same tokenizer and family, weaker. No Sinhala or Tamil test found | Yes, more easily |
| Qwen3.5 4B | not checked | Weaker in Sinhala: 0.49 against 0.73 in English, and 35% unusable Sinhala answers before training ([paper](https://arxiv.org/html/2607.20410v1)) | Yes |
| Tiny Aya | not checked | Tamil yes, Sinhala not in its [list](https://docs.cohere.com/docs/tiny-aya) | Yes |

## Tests
`python -m pytest model/tests -q` (no graphics card needed). One test runs the server's own code to
check that the prompts are the same and that the server accepts our replies.
