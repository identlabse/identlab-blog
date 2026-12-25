/* bashdrill stages.
   keys  = cheat sheet + key drills. k: accepted answers (tokens, see engine.js), d: what it does,
           show: how to print it, q: drill prompt (defaults to d), fn: readline function name
           (checked against real bash), nd: no drill, why: cheat-sheet note
           ('browser' | 'program' | 'config' | 'shell').
   tasks = terminal tasks. id must never change: progress is stored by id.
           line: the command line at the start, the caret mark ‸ is the cursor (default: end),
           hist: earlier commands, oldest first, files: directory contents, cmds: known commands,
           pre: keys run before the task starts (not counted), goal: { line, ran, argv },
           sol: reference solution. */
const STAGES = [
  {
    id: 'first', title: 'First keys', when: 'days 1–2',
    goal: 'Stop holding the arrow keys and Backspace. Jump to either end of the line, cut everything on one side of the cursor, undo, and run the previous command again.',
    how: ['These keys come from GNU readline, the library that edits the bash command line. The same keys work in psql, gdb and many other programs that prompt for a line.',
      'In zsh nearly all of them work too. The difference you will notice first: Ctrl-U in zsh deletes the whole line, in bash only the part before the cursor.'],
    keys: [
      { k: ['<C-a>'], d: 'start of the line', fn: 'beginning-of-line' },
      { k: ['<C-e>'], d: 'end of the line', fn: 'end-of-line' },
      { k: ['<C-u>'], d: 'cut from the cursor to the start of the line', fn: 'unix-line-discard' },
      { k: ['<C-k>'], d: 'cut from the cursor to the end of the line', fn: 'kill-line' },
      { k: ['<BS>', '<C-h>'], d: 'delete the character before the cursor', fn: 'backward-delete-char' },
      { k: ['<C-d>', '<Del>'], d: 'delete the character under the cursor', fn: 'delete-char' },
      { k: ['<C-_>'], show: 'Ctrl-_ or Ctrl-/', d: 'undo the last edit', fn: 'undo' },
      { k: ['<C-l>'], d: 'clear the screen, keep the line', fn: 'clear-screen' },
      { k: ['<C-p>', '<Up>'], d: 'previous command', fn: 'previous-history' },
      { k: ['<Down>', '<C-n>'], show: '↓', d: 'next command', fn: 'next-history' },
      { show: 'Ctrl-N', d: 'next command, without leaving the letter keys', fn: 'next-history', nd: true, why: 'browser' },
      { k: ['<C-c>'], d: 'drop this line and start a new one' },
      { k: ['<C-j>', '<CR>'], show: 'Enter or Ctrl-J', d: 'run the line; the cursor can be anywhere', q: 'Run the line from the middle of it', fn: 'accept-line' }
    ],
    tasks: [
      { id: 'first.start', t: 'Fix the first letter', d: 'The s is missing from systemctl. Go to the start of the line and type it.',
        line: 'ystemctl status nginx', goal: { line: 'systemctl status nginx' }, sol: '<C-a>s' },
      { id: 'first.end', t: 'Add a flag at the end', d: 'The cursor is at the start. Jump to the end and add -f.',
        line: '‸journalctl -u ssh', goal: { line: 'journalctl -u ssh -f' }, sol: '<C-e> -f' },
      { id: 'first.tail', t: 'Cut the tail', d: 'Keep the address and cut everything after the cursor.',
        line: 'curl -sI https://identlab.se/‸tags/bash/?utm_source=feed', goal: { line: 'curl -sI https://identlab.se/' }, sol: '<C-k>' },
      { id: 'first.clear', t: 'Empty the line', d: 'You do not want to run this. Clear the line without holding Backspace.',
        line: 'rm -rf /srv/www/releases/2026-12-01', goal: { line: '' }, sol: '<C-u>' },
      { id: 'first.head', t: 'Cut the head', d: 'The cursor is right before grep. Remove everything to the left of it.',
        line: 'cat access.log | ‸grep 404 access.log', goal: { line: 'grep 404 access.log' }, sol: '<C-u>' },
      { id: 'first.del', t: 'Delete under the cursor', d: 'The cursor is on the extra t. Delete it without moving.',
        line: 'ls -la /et‸tc/ssh', goal: { line: 'ls -la /etc/ssh' }, sol: '<C-d>' },
      { id: 'first.undo', t: 'Undo', d: 'You cleared a long command by accident. Bring it back.',
        line: 'ssh -L 8080:localhost:80 deploy@web-01', pre: '<C-u>', goal: { line: 'ssh -L 8080:localhost:80 deploy@web-01' }, sol: '<C-_>' },
      { id: 'first.again', t: 'Run it again', d: 'Run the previous command one more time.',
        line: '', hist: ['vim src/main.c', 'make test'], goal: { ran: ['make test'] }, sol: '<C-p><CR>' }
    ]
  },
  {
    id: 'words', title: 'Words', when: 'week 1',
    goal: 'Move and delete by whole words. Alt (Meta in the bash manual) works on words where Ctrl works on characters: Alt-F and Alt-B against Ctrl-F and Ctrl-B.',
    how: ['A word for the Alt keys is letters and digits only, so a path or a hyphenated name is several words. For Ctrl-W a word is anything between spaces.',
      'If Alt does nothing in your terminal, press Esc and then the key. On macOS turn it on once: Ghostty macos-option-as-alt = true, iTerm2 Profiles → Keys → Left Option key: Esc+, Terminal Use Option as Meta key.'],
    keys: [
      { k: ['<M-f>'], d: 'forward one word', fn: 'forward-word' },
      { k: ['<M-b>'], d: 'back one word', fn: 'backward-word' },
      { k: ['<C-f>', '<Right>'], d: 'forward one character', fn: 'forward-char' },
      { k: ['<C-b>', '<Left>'], d: 'back one character', fn: 'backward-char' },
      { k: ['<M-d>'], d: 'cut to the end of the word', fn: 'kill-word' },
      { k: ['<M-BS>'], d: 'cut back to the start of the word', fn: 'backward-kill-word' },
      { show: 'Ctrl-W', d: 'cut back to the previous space (a whole path or option)', fn: 'unix-word-rubout', nd: true, why: 'browser' },
      { k: ['<C-]>@'], show: 'Ctrl-] {char}', d: 'jump to the next given character', q: 'Jump forward to the next @', fn: 'character-search' },
      { k: ['<M-C-]>/'], show: 'Alt-Ctrl-] {char}', d: 'jump back to the previous given character', q: 'Jump back to the previous /', fn: 'character-search-backward' }
    ],
    tasks: [
      { id: 'words.forward', t: 'Word by word', d: 'Move the cursor to the outlined cell, right after push.',
        line: '‸git push origin main', goal: { line: 'git push‸ origin main' }, sol: '<M-f><M-f>' },
      { id: 'words.back', t: 'And back', d: 'Move the cursor back to the start of logs.',
        line: 'docker compose logs -f web', goal: { line: 'docker compose ‸logs -f web' }, sol: '<M-b><M-b><M-b>' },
      { id: 'words.rubout', t: 'Last word off', d: 'Delete only form at the end of the branch name.',
        line: 'git checkout feature/login-form', goal: { line: 'git checkout feature/login-' }, sol: '<M-BS>' },
      { id: 'words.replace', t: 'Swap a word', d: 'This is Fedora: replace apt with dnf.',
        line: 'sudo ‸apt install nginx', goal: { line: 'sudo dnf install nginx' }, sol: '<M-d>dnf' },
      { id: 'words.flag', t: 'A flag after the command', d: 'Add -rn right after grep.',
        line: 'grep TODO src/', goal: { line: 'grep -rn TODO src/' }, sol: '<C-a><M-f> -rn' },
      { id: 'words.host', t: 'Next host', d: 'Change web-01 to web-02.',
        line: 'ssh deploy@web-01 uptime', goal: { line: 'ssh deploy@web-02 uptime' }, sol: '<M-b><C-b><BS>2' },
      { id: 'words.option', t: 'Drop an option', d: 'Remove -n staging from the end.',
        line: 'kubectl get pods -n staging', goal: { line: 'kubectl get pods' }, sol: '<M-BS><M-BS><BS>' },
      { id: 'words.char', t: 'Jump to a character', d: 'Put the cursor on the @ sign in two key presses.',
        line: '‸scp build-2026-12.tar.gz deploy@web-01:/srv/files/', goal: { line: 'scp build-2026-12.tar.gz deploy‸@web-01:/srv/files/' }, sol: '<C-]>@' }
    ]
  },
  {
    id: 'kill', title: 'Cut and paste', when: 'week 2',
    goal: 'Everything you cut with Ctrl-U, Ctrl-K, Ctrl-W, Alt-D or Alt-Backspace goes to the kill ring, and Ctrl-Y pastes it back. Several cuts in a row are joined into one.',
    how: ['The kill ring belongs to this shell. It is separate from the system clipboard, so a cut here never overwrites what you copied elsewhere.',
      'The best everyday use: a half-typed command needs another one first. Ctrl-U, run the other command, Ctrl-Y.'],
    keys: [
      { k: ['<C-y>'], d: 'paste the last cut', fn: 'yank' },
      { k: ['<C-y><M-y>'], show: 'Ctrl-Y Alt-Y', d: 'paste, then replace it with the cut before it', q: 'Paste the cut before the last one', fn: 'yank-pop', at: 1 },
      { k: ['<M-\\>'], d: 'delete all spaces around the cursor', fn: 'delete-horizontal-space' },
      { k: ['<C-Space>'], d: 'set the mark at the cursor', fn: 'set-mark' },
      { k: ['<C-x><C-x>'], d: 'swap the cursor and the mark; with no mark set, jump to the start of the line and back', q: 'Swap the cursor and the mark', fn: 'exchange-point-and-mark' },
      { k: ['<C-x><BS>'], d: 'cut back to the start of the line', q: 'Cut to the start of the line, two-key version', fn: 'backward-kill-line' }
    ],
    tasks: [
      { id: 'kill.paste', t: 'Cut and paste', d: 'The arguments are in the wrong order. Move nginx to the end.',
        line: '‸nginx systemctl restart', goal: { line: 'systemctl restart nginx' }, sol: '<M-d><C-d><C-e> <C-y>' },
      { id: 'kill.stash', t: 'Not yet', d: 'You forgot to stage the files. Set this command aside, run git add -A, then bring it back.',
        line: 'git commit -m "Fix login redirect"', goal: { ran: ['git add -A'], line: 'git commit -m "Fix login redirect"' }, sol: '<C-u>git add -A<CR><C-y>' },
      { id: 'kill.twice', t: 'Paste twice', d: 'Compare the file with its .bak copy without typing the name again.',
        line: 'diff docker-compose.yml', goal: { line: 'diff docker-compose.yml docker-compose.yml.bak' }, sol: '<M-BS><M-BS><M-BS><C-y> <C-y>.bak' },
      { id: 'kill.ring', t: 'The cut before last', d: 'You cut /etc/nginx/nginx.conf first and /tmp/test.log after it. Paste the first one.',
        line: '', pre: '/etc/nginx/nginx.conf<C-u>/tmp/test.log<C-u>cat ', goal: { line: 'cat /etc/nginx/nginx.conf' }, sol: '<C-y><M-y>' },
      { id: 'kill.space', t: 'Too much space', d: 'Leave a single space at the cursor.',
        line: 'tar czf backup.tgz    ‸     src/', goal: { line: 'tar czf backup.tgz src/' }, sol: '<M-\\> ' }
    ]
  },
  {
    id: 'history', title: 'History', when: 'week 3',
    goal: 'Never type a command twice. Search for it with Ctrl-R, take its last argument with Alt-., replay a whole sequence with Ctrl-O.',
    how: ['In Ctrl-R, any editing key accepts the line and keeps it for editing, Enter runs it at once, Ctrl-G returns to what you had.',
      'Ctrl-S searches forward, but many terminals use it to freeze the output. Put stty -ixon in ~/.bashrc to free the key. If the screen looks dead, press Ctrl-Q.',
      'On macOS the terminal swallows Ctrl-O; stty discard undef gives it back.',
      'Worth having in ~/.bashrc: HISTSIZE=100000, HISTCONTROL=ignoreboth and shopt -s histappend.'],
    keys: [
      { k: ['<C-r>'], d: 'search back through the history; again: next older match', q: 'Search back through the history', fn: 'reverse-search-history' },
      { k: ['<C-s>'], d: 'search forward', fn: 'forward-search-history' },
      { k: ['<C-g>'], d: 'leave the search and restore the line', fn: 'abort' },
      { k: ['<M-.>', '<M-_>'], d: 'insert the last argument of the previous command; again: one command further back', q: 'Insert the last argument of the previous command', fn: 'yank-last-arg' },
      { k: ['<M-C-y>', '<M-1><M-.>'], d: 'insert the first argument of the previous command', fn: 'yank-nth-arg' },
      { k: ['<C-o>'], d: 'run this line and load the one after it from the history', fn: 'operate-and-get-next' },
      { k: ['<M-lt>'], show: 'Alt-<', d: 'oldest command in the history', fn: 'beginning-of-history' },
      { k: ['<M-gt>'], show: 'Alt->', d: 'back to the line you were typing', fn: 'end-of-history' },
      { k: ['<M-r>'], d: 'undo every edit made to this line', fn: 'revert-line' },
      { k: ['<M-p>'], d: 'ask for text, then search back for it', fn: 'non-incremental-reverse-search-history' }
    ],
    tasks: [
      { id: 'history.search', t: 'Find and run', d: 'Run the rsync command from the history.',
        line: '', hist: ['rsync -av --delete ./site/ web-01:/srv/www/', 'vim content/drills/_index.md', 'hugo server', 'git status', 'git diff --stat', 'git push'],
        goal: { ran: ['rsync -av --delete ./site/ web-01:/srv/www/'] }, sol: '<C-r>rs<CR>' },
      { id: 'history.older', t: 'The match before it', d: 'Connect to web-01, not to web-02. Search for ssh and step to the older match.',
        line: '', hist: ['ssh deploy@web-01', 'uptime', 'df -h', 'ssh deploy@web-02', 'free -h', 'journalctl -p err -b', 'dmesg --follow'],
        goal: { ran: ['ssh deploy@web-01'] }, sol: '<C-r>ssh<C-r><CR>' },
      { id: 'history.edit', t: 'Find and edit', d: 'Take the old dig command and ask for MX instead of A. Do not run it yet.',
        line: '', hist: ['dig +short identlab.se A', 'whois identlab.se', 'ping -c 3 identlab.se', 'curl -sI https://identlab.se/', 'ls'],
        goal: { line: 'dig +short identlab.se MX' }, sol: '<C-r>dig<C-e><BS>MX' },
      { id: 'history.abort', t: 'Never mind', d: 'The search found the wrong thing. Leave it and get your line back.',
        line: 'docker ps', hist: ['git fetch', 'git rebase origin/main', 'make'], pre: '<C-r>git', goal: { line: 'docker ps' }, sol: '<C-g>' },
      { id: 'history.lastarg', t: 'The last argument', d: 'Go into the directory you have just created.',
        line: 'cd ', hist: ['mkdir -p /srv/www/releases/2026-12-25'], goal: { line: 'cd /srv/www/releases/2026-12-25' }, sol: '<M-.>' },
      { id: 'history.lastarg2', t: 'One command further', d: 'Open the file from the command before the last one.',
        line: 'vim ', hist: ['cat /etc/caddy/Caddyfile', 'systemctl status caddy'], goal: { line: 'vim /etc/caddy/Caddyfile' }, sol: '<M-.><M-.>' },
      { id: 'history.firstarg', t: 'The first argument', d: 'Hash the archive you have just sent. It was the first argument of scp.',
        line: 'sha256sum ', hist: ['scp build-2026-12-25.tar.gz deploy@web-01:/srv/files/'], goal: { line: 'sha256sum build-2026-12-25.tar.gz' }, sol: '<M-C-y>' },
      { id: 'history.replay', t: 'Replay a sequence', d: 'Run make clean, make and make test again, in this order. Find the first one, then let Ctrl-O bring the rest.',
        line: '', hist: ['make clean', 'make', 'make test', 'vim src/main.c', 'git diff', 'ls -la build', 'du -sh build', 'git status'],
        goal: { ran: ['make clean', 'make', 'make test'] }, sol: '<C-r>cl<C-o><C-o><CR>' }
    ]
  },
  {
    id: 'bang', title: 'History expansion', when: 'week 4',
    goal: 'Reuse pieces of earlier commands as text: !! is the whole previous command, !$ its last word, and :h, :t, :s cut and change what you took.',
    how: ['shopt -s histverify puts the expanded line back for editing instead of running it. With sudo and rm in play it is worth turning on.',
      'Inside double quotes ! still expands, inside single quotes it does not.',
      'In interactive use Alt-. does the job of !$ and shows the result before you press Enter.'],
    keys: [
      { k: ['!!'], d: 'the previous command' },
      { k: ['!$', '!!$', '!!:$'], d: 'last word of the previous command' },
      { k: ['!^', '!!^', '!!:^', '!:1', '!!:1'], d: 'first argument of the previous command' },
      { k: ['!*', '!!*', '!!:*'], d: 'all arguments of the previous command' },
      { k: ['!:2', '!!:2'], show: '!:{n}', d: 'argument number n of the previous command', q: 'Second argument of the previous command' },
      { k: ['!-2'], show: '!-{n}', d: 'the command n lines back', q: 'The command before the previous one' },
      { k: ['!ssh'], show: '!{text}', d: 'last command that starts with the text', q: 'Last command that starts with ssh' },
      { k: ['!?log'], show: '!?{text}?', d: 'last command that contains the text', q: 'Last command that contains log' },
      { k: ['^foo^bar', '!!:s/foo/bar'], show: '^old^new', d: 'previous command with the first old replaced by new', q: 'Previous command with the first foo replaced by bar' },
      { k: ['!!:gs/foo/bar'], show: '!!:gs/old/new', d: 'the same for every match', q: 'Previous command with every foo replaced by bar' },
      { k: ['!$:h'], d: 'directory part of the last word', q: 'Directory part of the last word of the previous command' },
      { k: ['!$:t'], d: 'file name part of the last word', q: 'File name part of the last word of the previous command' },
      { k: ['!$:r'], d: 'last word without its extension', q: 'Last word of the previous command without its extension' },
      { k: ['!ssh:p'], show: '…:p', d: 'print the result, do not run it', q: 'Show the last command that starts with ssh, do not run it' },
      { k: ['<M-^>'], d: 'expand ! in the line now, before running it', fn: 'history-expand-line' }
    ],
    tasks: [
      { id: 'bang.sudo', t: 'Forgot sudo', d: 'The previous command needs root. Run it again with sudo.',
        line: '', hist: ['systemctl restart nginx'], goal: { ran: ['sudo systemctl restart nginx'] }, sol: 'sudo !!<CR>' },
      { id: 'bang.head', t: 'Where the file lives', d: 'Go to the directory of the file you have just edited.',
        line: '', hist: ['vim /etc/nginx/sites-available/blog.identlab.se.conf'], goal: { ran: ['cd /etc/nginx/sites-available'] }, sol: 'cd !$:h<CR>' },
      { id: 'bang.all', t: 'The same arguments', d: 'Stage exactly the files you have just created.',
        line: '', hist: ['touch notes.md todo.md links.md'], goal: { ran: ['git add notes.md todo.md links.md'] }, sol: 'git add !*<CR>' },
      { id: 'bang.quick', t: 'Quick fix', d: 'nginx is misspelled. Fix the word and run the command.',
        line: '', hist: ['journalctl -u ngnix --since today --no-pager'], goal: { ran: ['journalctl -u nginx --since today --no-pager'] }, sol: '^gni^gin<CR>' },
      { id: 'bang.global', t: 'Everywhere in the line', d: 'Do the same for prod: replace every staging.',
        line: '', hist: ['cp staging.env /srv/staging/staging.env'], goal: { ran: ['cp prod.env /srv/prod/prod.env'] }, sol: '!!:gs/staging/prod<CR>' },
      { id: 'bang.first', t: 'First argument', d: 'Check the hash of the file you have just copied.',
        line: '', hist: ['scp report-2026-12.pdf deploy@web-01:/srv/files/'], goal: { ran: ['sha256sum report-2026-12.pdf'] }, sol: 'sha256sum !^<CR>' },
      { id: 'bang.prefix', t: 'By the first letter', d: 'Run the last docker command again. It is the only one here that starts with d.',
        line: '', hist: ['docker compose up -d --build', 'curl -sI localhost', 'vim compose.yaml', 'git diff', 'git add -p', 'git commit'],
        goal: { ran: ['docker compose up -d --build'] }, sol: '!d<CR>' },
      { id: 'bang.look', t: 'Look before you run', d: 'Expand !$ in the line without running it.',
        line: 'rm -rf !$', hist: ['ls /srv/www/releases/2026-11-30'], goal: { line: 'rm -rf /srv/www/releases/2026-11-30' }, sol: '<M-^>' }
    ]
  },
  {
    id: 'complete', title: 'Completion', when: 'week 5',
    goal: 'Let bash type names for you. Tab completes as far as it can, a second Tab lists the choices, and a few more keys insert all of them at once.',
    how: ['Here Tab works as in the terminal. To leave the terminal with the keyboard, press Shift-Tab.',
      'The bash-completion package adds completion for options, branches, hosts and services. Fedora and Debian have it in the repositories.',
      'Three lines for ~/.inputrc: set completion-ignore-case on, set show-all-if-ambiguous on, set colored-stats on.'],
    keys: [
      { k: ['<Tab>'], d: 'complete the word', fn: 'complete' },
      { k: ['<Tab><Tab>', '<M-?>', '<M-=>'], show: 'Tab Tab or Alt-?', d: 'list the possible completions', fn: 'possible-completions', at: 1 },
      { k: ['<M-*>'], d: 'insert all possible completions', fn: 'insert-completions' },
      { k: ['<M-{>'], d: 'insert all completions as a {…,…} list', fn: 'complete-into-braces' },
      { k: ['<C-x>*'], d: 'replace a pattern such as *.log with the matching files', fn: 'glob-expand-word' },
      { k: ['<C-x>g'], d: 'list the files a pattern matches', fn: 'glob-list-expansions' },
      { k: ['<M-/>'], d: 'complete as a file name, whatever the command expects', fn: 'complete-filename' },
      { k: ['<M-$>'], d: 'complete as a variable name', fn: 'complete-variable' },
      { k: ['<M-!>'], d: 'complete as a command name', fn: 'complete-command' },
      { k: ['<M-~>'], d: 'complete as a user name', fn: 'complete-username' },
      { k: ['<M-@>'], d: 'complete as a host name', fn: 'complete-hostname' }
    ],
    tasks: [
      { id: 'complete.one', t: 'One match', d: 'Complete the file name.',
        line: 'cat RE', files: ['Makefile', 'README.md', 'src/', 'src/main.c'], goal: { line: 'cat README.md' }, sol: '<Tab>' },
      { id: 'complete.path', t: 'Down the path', d: 'Open src/main.c.',
        line: 'vim s', files: ['Makefile', 'README.md', 'src/', 'src/main.c', 'src/parser.c', 'src/parser_test.c'], goal: { line: 'vim src/main.c' }, sol: '<Tab>m<Tab>' },
      { id: 'complete.partial', t: 'Help it decide', d: 'Tab stops where the names differ. Type the next character and complete the December archive.',
        line: 'tar tzf b', files: ['backup-2026-11.tar.gz', 'backup-2026-12.tar.gz', 'notes.md'], goal: { line: 'tar tzf backup-2026-12.tar.gz' }, sol: '<Tab>2<Tab>' },
      { id: 'complete.command', t: 'Commands too', d: 'Complete the command name and add the rest.',
        line: 'systemc', cmds: ['systemctl', 'systemd-analyze', 'systemd-cgls'], goal: { line: 'systemctl --failed' }, sol: '<Tab>--failed' },
      { id: 'complete.space', t: 'Spaces in a name', d: 'Let Tab take care of escaping the spaces.',
        line: 'less F', files: ['Field Notes 2026.md', 'README.md'], goal: { line: 'less Field\\ Notes\\ 2026.md' }, sol: '<Tab>' },
      { id: 'complete.all', t: 'All of them', d: 'Insert every file from logs/ into the command.',
        line: 'gzip logs/', files: ['logs/', 'logs/access.log', 'logs/error.log', 'logs/debug.log'], goal: { line: 'gzip logs/access.log logs/debug.log logs/error.log' }, sol: '<M-*>' },
      { id: 'complete.braces', t: 'As a brace list', d: 'Insert both parser files as one brace list.',
        line: 'wc -l src/parser', files: ['src/', 'src/main.c', 'src/parser.c', 'src/parser_test.c'], goal: { line: 'wc -l src/parser{.c,_test.c}' }, sol: '<M-{>' },
      { id: 'complete.glob', t: 'See what rm will hit', d: 'Turn the pattern into the real file names before you run rm.',
        line: 'rm *.log', files: ['access.log', 'error.log', 'keep.txt', 'old.log'], goal: { line: 'rm access.log error.log old.log' }, sol: '<C-x>*' }
    ]
  },
  {
    id: 'transform', title: 'Change text', when: 'week 6',
    goal: 'Fix case and word order without retyping, and repeat a command with a numeric argument. Alt with a digit is the count: Alt-3 Alt-Backspace cuts three words.',
    how: ['Alt-- (minus) as the argument makes a command work backwards: Alt-- Alt-U uppercases the word before the cursor.',
      'Alt-# is a safe place for a dangerous line: it goes to the history as a comment, and you can find it with Ctrl-R later.'],
    keys: [
      { k: ['<M-u>'], d: 'uppercase to the end of the word', fn: 'upcase-word' },
      { k: ['<M-l>'], d: 'lowercase to the end of the word', fn: 'downcase-word' },
      { k: ['<M-c>'], d: 'capitalize the word', fn: 'capitalize-word' },
      { k: ['<M-t>'], d: 'swap the two words around the cursor', fn: 'transpose-words' },
      { show: 'Ctrl-T', d: 'swap the two characters around the cursor', fn: 'transpose-chars', nd: true, why: 'browser' },
      { k: ['<M-3><M-BS>'], show: 'Alt-{n} {key}', d: 'repeat the key n times', q: 'Cut three words back' },
      { k: ['<M--><M-u>'], show: 'Alt-- {key}', d: 'run the key in the other direction', q: 'Uppercase the word before the cursor' },
      { k: ['<C-v><Tab>'], show: 'Ctrl-V {key}', d: 'insert the next key literally', q: 'Insert a real tab character', fn: 'quoted-insert' },
      { show: 'Ctrl-Q {key}', d: 'the same as Ctrl-V', fn: 'quoted-insert', nd: true, why: 'browser' },
      { k: ['<M-#>'], d: 'comment the line out and save it to the history', fn: 'insert-comment' },
      { k: ['<M-C-e>'], d: 'expand variables, aliases and $(…) in the line', fn: 'shell-expand-line' }
    ],
    tasks: [
      { id: 'transform.upper', t: 'Shout', d: 'Environment variables are uppercase. Fix the name.',
        line: 'export ‸path_prefix=/opt/lab', goal: { line: 'export PATH_PREFIX=/opt/lab' }, sol: '<M-u><M-u>' },
      { id: 'transform.cap', t: 'Capital letter', d: 'Start the commit message with a capital letter.',
        line: 'git commit -m "‸fix login redirect"', goal: { line: 'git commit -m "Fix login redirect"' }, sol: '<M-c>' },
      { id: 'transform.lower', t: 'Backwards', d: 'Lowercase the word before the cursor without moving first.',
        line: 'cd /srv/RELEASES', goal: { line: 'cd /srv/releases' }, sol: '<M--><M-l>' },
      { id: 'transform.swap', t: 'Wrong order', d: 'cp takes the source first. Swap the two words.',
        line: 'cp destination source', goal: { line: 'cp source destination' }, sol: '<M-t>' },
      { id: 'transform.count', t: 'With a count', d: 'Cut the last four words of the path in one command and type etc.',
        line: 'ls -la /usr/share/doc/packages', goal: { line: 'ls -la /etc' }, sol: '<M-4><M-BS>etc' },
      { id: 'transform.ruler', t: 'Forty dashes', d: 'Insert 40 dashes with a numeric argument.',
        line: 'echo ', goal: { line: 'echo ----------------------------------------' }, sol: '<M-4>0-' },
      { id: 'transform.tab', t: 'A real tab', d: 'Insert a tab character between the quotes. It is shown as ⇥.',
        line: 'grep "‸" data.tsv', goal: { line: 'grep "\t" data.tsv' }, sol: '<C-v><Tab>' },
      { id: 'transform.comment', t: 'Save it for later', d: 'You are not sure about this one. Put it into the history as a comment, without running it.',
        line: 'rm -rf /srv/www/releases/2026-11-30', goal: { ran: ['#rm -rf /srv/www/releases/2026-11-30'] }, sol: '<M-#>' }
    ]
  },
  {
    id: 'braces', title: 'Braces', when: 'week 7',
    goal: 'Write a repeated argument once. Braces expand before the command runs, so cp file{,.bak} becomes cp file file.bak. The expanded command is shown under the line you run.',
    how: ['Braces are plain text: the files do not have to exist, which is why they work with mkdir and touch. A * pattern needs existing files.',
      'To check an expansion first, put echo in front of the command.',
      'Any command that gives the same arguments counts, typed in full or with braces.'],
    keys: [
      { k: ['cp a{,.bak}'], show: 'cp file{,.bak}', d: 'copy a file next to itself', q: 'Copy the file a to a.bak, with braces' },
      { k: ['mv {old,new}.md'], show: 'mv {old,new}.md', d: 'rename one part of a name', q: 'Rename old.md to new.md, with braces' },
      { k: ['{1..9}'], show: '{1..9}', d: 'numbers from 1 to 9' },
      { k: ['{01..12}'], show: '{01..12}', d: 'numbers from 01 to 12 with leading zeros' },
      { k: ['{0..10..5}'], show: '{a..b..step}', d: 'numbers with a step', q: '0 to 10 with a step of 5' },
      { k: ['{a..f}'], show: '{a..f}', d: 'letters from a to f' }
    ],
    tasks: [
      { id: 'braces.bak', t: 'Backup copy', d: 'Copy the config to the same name with .bak at the end.',
        line: '', goal: { argv: ['cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak'] }, sol: 'cp /etc/nginx/nginx.conf{,.bak}<CR>' },
      { id: 'braces.rename', t: 'Rename a part', d: 'Rename the draft to the final version.',
        line: '', goal: { argv: ['mv report-2026-draft.md report-2026-final.md'] }, sol: 'mv report-2026-{draft,final}.md<CR>' },
      { id: 'braces.dirs', t: 'Three directories', d: 'Create the three directories inside lab.',
        line: '', goal: { argv: ['mkdir -p lab/src lab/bin lab/docs'] }, sol: 'mkdir -p lab/{src,bin,docs}<CR>' },
      { id: 'braces.range', t: 'A range', d: 'Create five log files.',
        line: '', goal: { argv: ['touch log-1.txt log-2.txt log-3.txt log-4.txt log-5.txt'] }, sol: 'touch log-{1..5}.txt<CR>' },
      { id: 'braces.product', t: 'Every combination', d: 'Two brace lists in one word give every combination.',
        line: '', goal: { argv: ['mkdir -p dev/conf dev/logs prod/conf prod/logs'] }, sol: 'mkdir -p {dev,prod}/{conf,logs}<CR>' }
    ]
  },
  {
    id: 'macros', title: 'Editor and macros', when: 'week 8',
    goal: 'When a line gets too long, open it in your editor with Ctrl-X Ctrl-E. When the same edit repeats along a line, record it once and replay it.',
    how: ['Ctrl-X Ctrl-E uses $VISUAL, then $EDITOR. With vim in it, everything from the vim drills works on your command line. The command runs when you save and quit; empty the file to run nothing.',
      'fc opens the previous command in the editor the same way. fc -l lists the recent ones.'],
    keys: [
      { k: ['<C-x><C-e>'], d: 'open the line in $EDITOR and run it on exit', fn: 'edit-and-execute-command', why: 'program' },
      { k: ['fc<CR>'], show: 'fc', d: 'open the previous command in the editor', why: 'program' },
      { k: ['fc -l<CR>'], show: 'fc -l', d: 'list the recent commands with their numbers', why: 'shell' },
      { k: ['<C-x>('], d: 'start recording a macro', fn: 'start-kbd-macro' },
      { k: ['<C-x>)'], d: 'stop recording', fn: 'end-kbd-macro' },
      { k: ['<C-x>e'], d: 'replay the macro', fn: 'call-last-kbd-macro' }
    ],
    tasks: [
      { id: 'macros.bak', t: 'Record and replay', d: 'Add .bak to all four names. Record it on the first one, then replay it.',
        line: '‸a.conf b.conf c.conf d.conf', goal: { line: 'a.conf.bak b.conf.bak c.conf.bak d.conf.bak' }, sol: '<C-x>(<M-f><M-f>.bak<C-x>)<C-x>e<C-x>e<C-x>e' },
      { id: 'macros.quote', t: 'Same edit, five times', d: 'Put -v in front of every path. Start each step at the space before the path.',
        line: 'docker run‸ /etc /opt /srv /tmp /var', goal: { line: 'docker run -v /etc -v /opt -v /srv -v /tmp -v /var' }, sol: '<C-x>( -v<M-f><C-x>)<C-x>e<C-x>e<C-x>e<C-x>e' }
    ]
  },
  {
    id: 'jobs', title: 'Jobs and directories', when: 'week 9',
    goal: 'Suspend a program instead of opening another terminal, send it to the background, and move between directories without typing paths.',
    how: ['Try it with vim: Ctrl-Z, look something up in the shell, fg. The editor comes back exactly as you left it.',
      'A job started in this shell can die with it. disown -h keeps it running after you log out; for anything long use tmux or systemd-run.',
      'Ctrl-S freezes the output and Ctrl-Q resumes it. Most "hung" terminals are just this.'],
    keys: [
      { k: ['<C-z>'], d: 'suspend the running program', why: 'program' },
      { k: ['fg<CR>'], show: 'fg', d: 'bring it back to the foreground', q: 'Bring the suspended program back', why: 'program' },
      { k: ['bg<CR>'], show: 'bg', d: 'let it continue in the background', q: 'Let the suspended program continue in the background', why: 'program' },
      { k: ['jobs<CR>'], show: 'jobs', d: 'list the jobs of this shell', why: 'program' },
      { k: ['fg %2<CR>', '%2<CR>'], show: 'fg %{n}', d: 'bring back job n', q: 'Bring back job 2', why: 'program' },
      { k: ['kill %1<CR>'], show: 'kill %{n}', d: 'end job n', q: 'End job 1', why: 'program' },
      { k: ['<C-\\>'], d: 'force a program to quit when Ctrl-C does not help', why: 'program' },
      { k: ['<C-d>'], d: 'on an empty line: end of input, leave the shell', q: 'Leave the shell from an empty line' },
      { show: 'Ctrl-Q', d: 'resume output frozen by Ctrl-S', nd: true, why: 'browser' },
      { k: ['cd -<CR>'], show: 'cd -', d: 'back to the previous directory', why: 'shell' },
      { k: ['cd<CR>'], show: 'cd', d: 'to the home directory', why: 'shell' },
      { k: ['pushd /etc<CR>'], show: 'pushd {dir}', d: 'go to a directory and remember this one', q: 'Go to /etc and remember where you were', why: 'shell' },
      { k: ['popd<CR>'], show: 'popd', d: 'return to the remembered directory', why: 'shell' },
      { k: ['$_'], d: 'last argument of the previous command, also in scripts', why: 'shell' },
      { k: ['$?'], d: 'exit status of the previous command', why: 'shell' }
    ],
    tasks: []
  },
  {
    id: 'inputrc', title: 'Make it yours', when: 'week 10',
    goal: 'Look up what a key does, bind your own, and keep the settings in ~/.inputrc so every readline program follows them.',
    how: ['A small ~/.inputrc that changes no default key: set completion-ignore-case on, set show-all-if-ambiguous on, set mark-symlinked-directories on.',
      'The most useful extra binding makes the arrow keys search by what you have typed: "\\e[A": history-search-backward and "\\e[B": history-search-forward. It changes what ↑ does on a non-empty line, so decide on purpose.',
      'After an edit press Ctrl-X Ctrl-R to load the file again; no new shell needed.',
      'readline also has a vi mode: set -o vi. The keys of these drills are the emacs mode, which is the default; set -o emacs returns to it.'],
    keys: [
      { k: ['<C-x><C-r>'], d: 'load ~/.inputrc again', fn: 're-read-init-file', why: 'config' },
      { k: ['<C-x><C-v>'], d: 'show the bash version', fn: 'display-shell-version', why: 'config' },
      { k: ['bind -P<CR>', 'bind -p<CR>'], show: 'bind -P', d: 'list all functions and their keys', q: 'List all readline functions and their keys', why: 'config' },
      { k: ['bind -q yank<CR>'], show: 'bind -q {function}', d: 'which keys run a function', q: 'Which keys run the function yank?', why: 'config' },
      { k: ['bind -v<CR>', 'bind -V<CR>'], show: 'bind -v', d: 'list the readline settings', why: 'config' },
      { k: ['set -o vi<CR>'], show: 'set -o vi', d: 'switch the line editor to vi keys', why: 'config' },
      { k: ['set -o emacs<CR>'], show: 'set -o emacs', d: 'switch back to the default keys', why: 'config' }
    ],
    tasks: []
  }
];
if (typeof module !== 'undefined') module.exports = { STAGES };
