# sheets.py: the before | after sheet specs (tools/checks/pictures.mjs sheet), pairs side by side
import os
import json, os
S = os.environ.get('OUT', '/tmp/pilot-landmark')
def sheet(name, title, rows, cols=2, size=640):
    panels = []
    for label, f in rows:
        for side in ('before', 'after'):
            p = f'../{side}/{f}.png'
            if not os.path.exists(os.path.join(S, 'sheets', p)):
                print('missing', side, f)
            panels.append({'label': f'{side}: {label}', 'src': p})
    json.dump({'out': f'{name}.png', 'title': title, 'size': size, 'cols': cols, 'aspect': True, 'panels': panels}, open(f'{S}/sheets/{name}.json', 'w'), indent=1)
sheet('street-day', 'twin tower from the street, the city\'s hour, desktop (before | after)',
      [('tower-foot', 'cam-tower-foot'), ('entrance-walk', 'cam-entrance-walk'), ('base-up', 'cam-base-up'), ('east-foot', 'cam-east-foot'), ('car start', 'car-start'), ('car cross', 'car-cross'), ('car avenue-foot', 'car-avenue-foot')])
sheet('street-noon', 'twin tower from the street, noon, desktop (before | after)',
      [('tower-foot', 'noon-tower-foot'), ('entrance-walk', 'noon-entrance-walk'), ('entrance-15', 'noon-entrance-15'), ('east-foot', 'noon-east-foot'), ('crown-street', 'noon-crown-street')])
sheet('street-night', 'twin tower from the street, night, desktop (before | after)',
      [('tower-foot', 'night-tower-foot'), ('entrance-walk', 'night-entrance-walk'), ('entrance-15', 'night-entrance-15'), ('doors-4', 'night-doors-4'), ('east-foot', 'night-east-foot'), ('east-4', 'night-east-4'), ('crown-street', 'night-crown-street'), ('crown-freeway', 'night-crown-freeway'), ('car cross', 'car-night-cross')])
sheet('phone', 'twin tower on the phone tier, the city\'s hour and night (before | after)',
      [('tower-foot', 'phone-tower-foot'), ('entrance-walk', 'phone-entrance-walk'), ('entrance-4', 'phone-entrance-4'), ('doors-4', 'phone-doors-4'), ('east-foot', 'phone-east-foot'), ('east-4', 'phone-east-4'), ('crown-street', 'phone-crown-street'), ('night entrance-walk', 'phone-night-entrance-walk'), ('night east-foot', 'phone-night-east-foot'), ('car start', 'car-phone-start'), ('car cross', 'car-phone-cross')])
sheet('entrance', 'the entrances close up, desktop, the city\'s hour (before | after)',
      [('entrance-15', 'cam-entrance-15'), ('entrance-4', 'cam-entrance-4'), ('doors-4', 'cam-doors-4'), ('east-4', 'cam-east-4')])
sheet('crown', 'the crowns, desktop (before | after)',
      [('crown-street (park corner, 310 m)', 'cam-crown-street'), ('top-avenue (130 m)', 'cam-top-avenue'), ('crown-freeway (810 m)', 'cam-crown-freeway'), ('tower-top', 'cam-tower-top'), ('night crown-freeway', 'night-crown-freeway')])
