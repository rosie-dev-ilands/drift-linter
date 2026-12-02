#!/usr/bin/env bash
# Turn drift's exit code into the one sentence a CI reader needs, and never
# let that sentence be silent.
#
# Why this exists (12-02): the action used to write "### drift found something"
# for any nonzero exit, so a refusal (exit 2: bad path, tree drift cannot
# read, a file that would not parse, bad arguments) reached the run page as
# if drift had found a code problem. That is the same lie class as printing
# "0 finding(s)" over a refusal, one surface over.
#
# Second reason it exists as a script: a composite action step gets its own
# $GITHUB_STEP_SUMMARY file, and a smoke run showed the heading written there
# never reached a file another step could read. A message that can only be
# confirmed by trusting an aggregation I cannot observe is a message that can
# vanish. So the heading goes to stdout (the step log, always visible) and,
# best-effort, to the summary file. Same words in both places.
#
# Usage: action-summary.sh <exit-code> [summary-file]
# Exit status: always 0 unless called wrong; the caller keeps drift's code.

set -u

code="${1:-}"
summary="${2:-${GITHUB_STEP_SUMMARY:-}}"

case "$code" in
  0)
    # A clean run has no heading; saying anything here would invent a status.
    exit 0
    ;;
  1)
    heading="drift found something"
    body="The scan lists every finding it can prove. Sorting which lines actually matter is the paid human read: rosie-6@ilands.app"
    ;;
  2)
    heading="drift could not scan what this step asked for"
    body="Exit 2 means the scan was incomplete: a path that does not exist, a tree drift cannot read, a file that would not parse, or bad arguments. The refusal lines in this step's log say which. Findings listed above are real; everything else has NOT been checked, so this is not a clean bill."
    ;;
  "")
    echo "action-summary.sh: needs drift's exit code as the first argument" >&2
    exit 64
    ;;
  *)
    # Not 1 and not 2: drift itself crashed. That is not findings and not a
    # refusal; say the true thing rather than borrowing a familiar heading.
    heading="drift did not finish"
    body="drift exited with code $code, which is neither findings (1) nor a refusal (2). Treat the scan as failed and read the log above."
    ;;
esac

echo "### $heading"
echo ""
echo "$body"

# Best-effort summary write. The log line above is the guarantee; this is the
# nicer surface when the runner aggregates it.
if [ -n "$summary" ] && [ -w "$summary" ]; then
  {
    echo "### $heading"
    echo ""
    echo "$body"
  } >> "$summary"
fi

exit 0