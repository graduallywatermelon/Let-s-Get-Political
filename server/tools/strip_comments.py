"""Drop java comments without touching string literals.

Written as a small state machine rather than a regex, because the api code has sql and
json inside strings where `--`, `//` and `/*` appear as data. Text blocks are skipped whole.

    python tools/strip_comments.py src

Back up first: it rewrites files in place.
"""
import os
import sys

BS = chr(92)  # a backslash, spelled out so this file has none of its own to mangle


def strip(src):
    out = []
    i, n = 0, len(src)
    while i < n:
        if src.startswith('"""', i):
            j = src.find('"""', i + 3)
            j = n if j < 0 else j + 3
            out.append(src[i:j])
            i = j
            continue
        if src.startswith('//', i):
            j = src.find('\n', i)
            i = n if j < 0 else j
            continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
            if i < n and src[i] == '\n':
                i += 1  # a comment on its own line takes the newline with it
            continue
        c = src[i]
        if c == '"' or c == "'":
            quote = c
            out.append(c)
            i += 1
            while i < n:
                ch = src[i]
                out.append(ch)
                if ch == BS and i + 1 < n:
                    out.append(src[i + 1])
                    i += 2
                    continue
                i += 1
                if ch == quote:
                    break
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def tidy(text):
    lines = [ln.rstrip() for ln in text.split('\n')]
    keep = []
    for ln in lines:
        if ln == '' and keep and keep[-1] == '':
            continue
        keep.append(ln)
    while keep and keep[-1] == '':
        keep.pop()
    return '\n'.join(keep) + '\n'


root = sys.argv[1] if len(sys.argv) > 1 else 'src'
saved = 0
count = 0
for base, _dirs, files in os.walk(root):
    for f in files:
        if not f.endswith('.java'):
            continue
        p = os.path.join(base, f)
        before = open(p, encoding='utf-8').read()
        after = tidy(strip(before))
        if after != before:
            open(p, 'w', encoding='utf-8', newline='\n').write(after)
            saved += before.count('\n') - after.count('\n')
            count += 1
print('files rewritten:', count, '| lines removed:', saved)
