#!/usr/bin/env python3
"""metric.py: measure a project's key metrics and record how each LLM attempt changed them.

Lives in <project>/metric/ next to:
  metrics.json     what is measured, why, and how to read each number
  attempts.jsonl   one line per attempt: who (which model), what was tried, the numbers, the change
  README.md        the same history as tables (generated; do not edit)

  python3 metric/metric.py measure                 run the measurements, print the numbers, record nothing
  python3 metric/metric.py record --model <model> --what "<what was tried>" [--verdict kept|dropped|baseline]
  python3 metric/metric.py report                  rebuild README.md
  python3 <skill>/scripts/metric.py init <project> create <project>/metric/ with this script and a starter metrics.json

Options for measure / record:
  --only a,b    only these metric ids (the others are recorded as not measured)
  --no-run      do not run the commands; read the result files as they are now
"""
import argparse, datetime, json, os, re, shutil, statistics, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)          # the project: this script sits in <project>/metric/
AGG = {'max': max, 'min': min, 'sum': sum, 'mean': statistics.fmean, 'median': statistics.median}

STARTER = {
    "project": "",
    "goal": "One or two sentences: what the owner wants to get better.",
    "not_measured": "What matters but has no honest number (and how it is judged instead).",
    "metrics": [{
        "id": "example", "name": "Example metric", "why": "Why this number matters to the goal.",
        "role": "move", "better": "higher", "unit": "", "noise": 0,
        "run": "echo 42", "read": {"regex": "([0-9.]+)"}
    }]
}


def walk(obj, path):
    """Values at a dotted path; `*` fans out over a list's items or a dict's values."""
    found = [obj]
    for key in path.split('.'):
        nxt = []
        for o in found:
            if key == '*':
                nxt += list(o.values()) if isinstance(o, dict) else list(o)
            elif isinstance(o, list):
                nxt.append(o[int(key)])
            else:
                nxt.append(o[key])
        found = nxt
    return found


def read_value(m, out, started):
    r = m['read']
    text = out
    if 'file' in r:
        path = os.path.join(ROOT, r['file'])
        if started and os.path.getmtime(path) < started - 1:
            raise ValueError(f"{r['file']} is older than this run: the command did not write it")
        with open(path) as f:
            text = f.read()
    if 'path' in r:
        vals = walk(json.loads(text), r['path'])
    else:
        vals = [float(x) for x in re.findall(r.get('regex', r'(-?[0-9.]+)'), text)]
        if 'agg' not in r:
            vals = vals[-1:]                      # the last match is the result line
    if r.get('agg') == 'count':
        return len(vals)
    vals = [v for v in vals if isinstance(v, (int, float)) and not isinstance(v, bool)]
    if 'agg' in r:
        return AGG[r['agg']](vals)
    if len(vals) != 1:
        raise ValueError(f'expected one number, found {len(vals)} (add "agg": max / min / sum / mean / median / count)')
    return vals[0]


def measure(defs, only, run):
    values, problems, ran = {}, {}, {}
    for m in defs['metrics']:
        if only and m['id'] not in only:
            continue
        cmd = m.get('run') if run else None
        if cmd and cmd not in ran:
            print(f'  running: {cmd}', file=sys.stderr)
            started = time.time()
            p = subprocess.run(cmd, shell=True, cwd=ROOT, capture_output=True, text=True, timeout=m.get('timeout', 3600))
            ran[cmd] = (started, p.stdout + p.stderr, p.returncode)
        started, out, code = ran.get(cmd, (0, '', 0))
        try:
            values[m['id']] = round(float(read_value(m, out, started)), 4)
            if code:
                problems[m['id']] = f'command exited {code}'
        except Exception as e:                    # a number that cannot be read is recorded as missing, with the reason
            values[m['id']] = None
            problems[m['id']] = f'{type(e).__name__}: {e}' + (f' (command exited {code})' if code else '')
    return values, problems


def load():
    with open(os.path.join(HERE, 'metrics.json')) as f:
        defs = json.load(f)
    attempts = []
    log = os.path.join(HERE, 'attempts.jsonl')
    if os.path.exists(log):
        with open(log) as f:
            attempts = [json.loads(line) for line in f if line.strip()]
    return defs, attempts


def git(*args):
    p = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True)
    return p.stdout.strip() if p.returncode == 0 else ''


def fmt(v, signed=False):
    if v is None:
        return '–'
    s = f'{v:+.4g}' if signed else f'{v:.5g}'
    return s


def judge(m, delta):
    """better / worse / same, by the metric's direction and its noise."""
    if delta is None:
        return ''
    if abs(delta) <= m.get('noise', 0):
        return 'same'
    return 'better' if (delta > 0) == (m.get('better', 'higher') == 'higher') else 'worse'


def record(args):
    defs, attempts = load()
    only = set(args.only.split(',')) if args.only else None
    values, problems = measure(defs, only, not args.no_run)
    standing = [a for a in attempts if a['verdict'] != 'dropped']   # a dropped attempt was reverted: not a reference
    delta, total = {}, {}
    for mid, v in values.items():
        prior = [a['values'][mid] for a in standing if a['values'].get(mid) is not None]
        delta[mid] = round(v - prior[-1], 4) if v is not None and prior else None
        total[mid] = round(v - prior[0], 4) if v is not None and prior else None
    row = {
        'n': len(attempts), 'date': datetime.datetime.now().astimezone().strftime('%Y-%m-%dT%H:%M%z'),
        'model': args.model, 'what': args.what, 'verdict': args.verdict or ('kept' if attempts else 'baseline'),
        'branch': git('rev-parse', '--abbrev-ref', 'HEAD'), 'commit': git('rev-parse', '--short', 'HEAD'),
        'dirty': bool(git('status', '--porcelain', '--', '.', ':!metric')),
        'values': values, 'delta': delta, 'from_baseline': total,
    }
    if problems:
        row['problems'] = problems
    if args.note:
        row['note'] = args.note
    with open(os.path.join(HERE, 'attempts.jsonl'), 'a') as f:
        f.write(json.dumps(row) + '\n')
    report()
    print(f"attempt {row['n']} ({row['verdict']}, {row['model']}): {row['what']}")
    show(defs, values, delta, problems)


def show(defs, values, delta, problems):
    for m in defs['metrics']:
        if m['id'] not in values:
            continue
        d = delta.get(m['id'])
        change = f"  {fmt(d, True)} {judge(m, d)}" if d is not None else ''
        why = f"  [{problems[m['id']]}]" if m['id'] in problems else ''
        print(f"  {m['name']}: {fmt(values[m['id']])} {m.get('unit', '')}{change}{why}")


def report():
    defs, attempts = load()
    ms = defs['metrics']
    L = [f"# Metrics: {defs.get('project') or os.path.basename(ROOT)}", '',
         'Generated by `metric/metric.py` from `metrics.json` and `attempts.jsonl`. Do not edit by hand.', '',
         f"**Goal.** {defs.get('goal', '')}", '']
    if defs.get('not_measured'):
        L += [f"**Not a number here.** {defs['not_measured']}", '']
    L += ['## What is measured', '', '| Metric | Why it matters | Better | Role | How |', '|---|---|---|---|---|']
    for m in ms:
        how = f"`{m['run']}`" if m.get('run') else f"`{m['read'].get('file', '')}`"
        L.append(f"| **{m['name']}** (`{m['id']}`) | {m.get('why', '')} | {m.get('better', 'higher')} | {m.get('role', 'move')} | {how} |")
    standing = [a for a in attempts if a['verdict'] != 'dropped']
    if standing:
        L += ['', '## Where it stands', '', '| Metric | Baseline | Now | Change | |', '|---|---|---|---|---|']
        for m in ms:
            vals = [a['values'][m['id']] for a in standing if a['values'].get(m['id']) is not None]
            if not vals:
                L.append(f"| {m['name']} | – | – | | not measured yet |")
                continue
            d = round(vals[-1] - vals[0], 4)
            pct = f' ({d / vals[0] * 100:+.1f} %)' if vals[0] and d else ''
            L.append(f"| {m['name']} | {fmt(vals[0])} | {fmt(vals[-1])} {m.get('unit', '')} | {fmt(d, True)}{pct} | {judge(m, d)} |")
    L += ['', '## Attempts', '', 'One row per attempt by a model. Each cell: the number, then its change from the last attempt that stands '
          '(baseline or kept). A dropped attempt was reverted.', '',
          '| # | Date | Model | What was tried | Verdict | ' + ' | '.join(m['name'] for m in ms) + ' |',
          '|---|---|---|---|---|' + '---|' * len(ms)]
    for a in attempts:
        cells = []
        for m in ms:
            v, d = a['values'].get(m['id']), a.get('delta', {}).get(m['id'])
            cells.append(fmt(v) + (f" ({fmt(d, True)} {judge(m, d)})" if d is not None else ''))
        what = a['what'] + (f" *({a['note']})*" if a.get('note') else '')
        L.append(f"| {a['n']} | {a['date'][:10]} | {a['model']} | {what} | {a['verdict']} | " + ' | '.join(cells) + ' |')
    models = sorted({a['model'] for a in attempts if a['verdict'] != 'baseline'})
    if models:
        L += ['', '## By model', '', 'Net change from each model\'s kept attempts.', '',
              '| Model | Attempts | Kept | Dropped | ' + ' | '.join(m['name'] for m in ms) + ' |', '|---|---|---|---|' + '---|' * len(ms)]
        for model in models:
            mine = [a for a in attempts if a['model'] == model and a['verdict'] != 'baseline']
            kept = [a for a in mine if a['verdict'] == 'kept']
            cells = []
            for m in ms:
                ds = [a['delta'][m['id']] for a in kept if a.get('delta', {}).get(m['id']) is not None]
                net = round(sum(ds), 4) if ds else None
                cells.append(f"{fmt(net, True)} {judge(m, net)}" if ds else '–')
            L.append(f"| {model} | {len(mine)} | {len(kept)} | {len(mine) - len(kept)} | " + ' | '.join(cells) + ' |')
    with open(os.path.join(HERE, 'README.md'), 'w') as f:
        f.write('\n'.join(L) + '\n')


def init(project):
    dest = os.path.join(os.path.abspath(project), 'metric')
    os.makedirs(dest, exist_ok=True)
    if os.path.abspath(HERE) != dest:
        shutil.copy2(os.path.abspath(__file__), os.path.join(dest, 'metric.py'))
    defs = os.path.join(dest, 'metrics.json')
    if not os.path.exists(defs):
        with open(defs, 'w') as f:
            json.dump(dict(STARTER, project=os.path.basename(os.path.abspath(project))), f, indent=2)
            f.write('\n')
    print(f'{dest}: edit metrics.json, then record the baseline:\n'
          f'  python3 metric/metric.py record --model <model> --what "Baseline: <state>"')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    sub.add_parser('init').add_argument('project')
    for name in ('measure', 'record'):
        p = sub.add_parser(name)
        p.add_argument('--only', help='comma-separated metric ids')
        p.add_argument('--no-run', action='store_true', help='read the result files as they are; run nothing')
        if name == 'record':
            p.add_argument('--model', required=True, help='the model that made this attempt, e.g. claude-opus-5-5')
            p.add_argument('--what', required=True, help='one sentence: what was tried')
            p.add_argument('--verdict', choices=['baseline', 'kept', 'dropped'])
            p.add_argument('--note', help='anything a reader needs to trust the row (noise, a failed guard, a caveat)')
    sub.add_parser('report')
    args = ap.parse_args()
    if args.cmd == 'init':
        init(args.project)
    elif args.cmd == 'report':
        report()
    elif args.cmd == 'record':
        record(args)
    else:
        defs, _ = load()
        values, problems = measure(defs, set(args.only.split(',')) if args.only else None, not args.no_run)
        show(defs, values, {}, problems)


if __name__ == '__main__':
    main()
