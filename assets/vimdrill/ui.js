/* Interface strings (English only: the blog is English-only). */
const UI = {
  title: 'Vim and Neovim drills',
  of: (a, b) => `${a} of ${b}`, reset: 'Reset progress', resetSure: 'Really reset?',
  share: 'Share', copied: 'Link copied', copyHint: 'Copy the link:', shareText: 'Vim and Neovim key drills',
  r1: ['15–20 minutes every day', 'Reflexes come from frequency, not from long sessions.'],
  r2: ['Next stage after a clean round', 'Move on once you pass the stage drills without mistakes.'],
  r3: ['Work in Vim from day one', 'New keys stick on real files; the drills only introduce them.'],
  note: 'You need a physical keyboard. Ctrl-[ works as Esc. While the editor has focus, every key goes to the editor, including the blog search keys / and Ctrl-K; Tab moves focus out. Keys your browser keeps for itself, such as Ctrl-W, are in the cheat sheets only. Progress is stored in this browser.',
  progress: 'Progress',
  stages: 'Stages', stage: (n, w) => `Stage ${n} · ${w}`, cheat: 'Stage cheat sheet', outside: 'Outside the trainer', or: 'or',
  tabTasks: 'Editor tasks', tabDrill: 'Key drills',
  want: 'Expected result', goal: 'Goal', goalCur: (r, c) => `Cursor in the outlined cell: line ${r}, column ${c}.`,
  clean: 'Clean.', ok: 'Done.', score: (n, p) => `Keystrokes: ${n}, reference: ${p}.`, shorter: 'A shorter way:',
  nextTask: 'Enter: next task', toDrill: 'Enter: go to the key drills',
  pressed: (n, p) => `${n} pressed · reference ${p}`, best: (b) => ` · best ${b}`, solution: 'Solution:',
  restart: 'Restart', showSol: 'Show solution', hideSol: 'Hide solution', veil: 'click here and type',
  ariaEd: 'Task editor', ariaDrill: 'Key drill',
  roundDone: 'Round complete', firstTry: (a, b) => `First try: ${a} of ${b}`,
  roundMiss: (n) => `Mistakes: ${n}. Enter: another round.`, roundClean: 'No mistakes. You can move on to the next stage. Enter: another round.',
  what: (n) => `What do you press? · ${n} left`, fix: (a) => `Correct: ${a}. Type it to lock it in.`,
  typeIt: 'Type the command. Backspace erases.', sRight: 'correct', sMiss: 'mistakes', sStreak: 'streak', again: 'Start over',
  noTasks: 'These keys need real files, windows or a language server, so this stage has key drills only.',
  why: {
    browser: 'cheat sheet only: your browser keeps this key',
    files: 'needs real files, not in the editor tasks',
    view: 'needs windows, folds or scrolling, not in the editor tasks',
    lsp: 'needs a language server, not in the editor tasks',
    multi: 'multiple cursors, not in the editor tasks'
  }
};
if (typeof module !== 'undefined') module.exports = { UI };
