/* Interface strings (English only: the blog is English-only). */
const UI = {
  title: 'Bash and readline drills',
  of: (a, b) => `${a} of ${b}`, reset: 'Reset progress', resetSure: 'Really reset?',
  share: 'Share', copied: 'Link copied', copyHint: 'Copy the link:', shareText: 'Bash and readline key drills',
  r1: ['10–15 minutes every day', 'Reflexes come from frequency, not from long sessions.'],
  r2: ['Next stage after a clean round', 'Move on once you pass the stage drills without mistakes.'],
  r3: ['One new key a day in your shell', 'Pick a key from the stage and use it at work until it sticks.'],
  note: 'You need a physical keyboard. If Alt does not reach the page, press Esc and then the key: it counts as one keystroke. While the terminal has focus, every key goes to it, including Tab and the blog search keys / and Ctrl-K; Shift-Tab moves focus out. Keys your browser keeps for itself, such as Ctrl-W, are in the cheat sheets only. Nothing you type here is run or sent anywhere. Progress is stored in this browser.',
  progress: 'Progress',
  stages: 'Stages', stage: (n, w) => `Stage ${n} · ${w}`, cheat: 'Stage cheat sheet', outside: 'Outside the trainer', or: 'or',
  tabTasks: 'Terminal tasks', tabDrill: 'Key drills',
  want: 'Expected line', wantRun: 'Run this', wantRuns: 'Run these, in order', wantThen: 'Then have this on the line', wantCur: 'Cursor in the outlined cell', wantEmpty: 'An empty line',
  histLbl: 'History, newest last', filesLbl: 'Files here',
  clean: 'Clean.', ok: 'Done.', score: (n, p) => `Keystrokes: ${n}, reference: ${p}.`, shorter: 'A shorter way:', refWay: 'Reference:',
  nextTask: 'Enter: next task', toDrill: 'Enter: go to the key drills',
  pressed: (n, p) => `${n} pressed · reference ${p}`, best: (b) => ` · best ${b}`, solution: 'Solution:',
  retry: 'Not the goal yet. The task is back at its start.',
  restart: 'Restart', showSol: 'Show solution', hideSol: 'Hide solution', veil: 'click here and type',
  ariaEd: 'Task terminal. Shift-Tab leaves it.', ariaDrill: 'Key drill. Shift-Tab leaves it.',
  mode: 'emacs mode', modeSearch: 'searching', modeRec: 'recording macro', modeQuote: 'next key: literal', modeFind: 'next key: find it', lastCut: (s) => `last cut: ${s}`,
  roundDone: 'Round complete', firstTry: (a, b) => `First try: ${a} of ${b}`,
  roundMiss: (n) => `Mistakes: ${n}. Enter: another round.`, roundClean: 'No mistakes. You can move on to the next stage. Enter: another round.',
  what: (n) => `What do you press? · ${n} left`, fix: (a) => `Correct: ${a}. Type it to lock it in.`,
  typeIt: 'Press the keys or type the command. Backspace erases typed text.', sRight: 'correct', sMiss: 'mistakes', sStreak: 'streak', again: 'Start over',
  noTasks: 'These keys need running programs, real directories or your own settings, so this stage has key drills only.',
  why: {
    browser: 'cheat sheet only: your browser keeps this key',
    program: 'needs a real program, not in the terminal tasks',
    shell: 'needs a real shell session, not in the terminal tasks',
    config: 'works on your own settings, not in the terminal tasks'
  }
};
if (typeof module !== 'undefined') module.exports = { UI };
