#!/usr/bin/env python3
"""Builds the other two ad landing pages from index.html (the page for women buying for him).

    python3 scripts/landing-variants.py

index.html stays the source of truth for layout and design: edit it, then run this script so
for-her.html (men buying for her) and for-us.html (gender-neutral) pick up the change with
their own copy. Every replacement must match exactly once, so the script stops loudly if
index.html changed in a way that needs the copy below updated too.
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = (ROOT / 'index.html').read_text()

COMMON_META = lambda page, title, desc: [
    ('<title>Our Moons · The Three Moons print for the night you met</title>', f'<title>{title}</title>'),
    ('<meta property="og:title" content="Our Moons · The Three Moons print for the night you met">', f'<meta property="og:title" content="{title}">'),
    ('<meta name="description" content="A personalised print of the moon on the night you were born, the night he was born and the night you met, with a relationship moon reading. Free worldwide shipping over $99.">',
     f'<meta name="description" content="{desc}">'),
    ('<meta property="og:description" content="A personalised print of the moon on the night you were born, the night he was born and the night you met, with a relationship moon reading. Free worldwide shipping over $99.">',
     f'<meta property="og:description" content="{desc}">'),
    ('<link rel="canonical" href="https://ourmoonsco.com/">', f'<link rel="canonical" href="https://ourmoonsco.com{page}">'),
    ('<meta property="og:url" content="https://ourmoonsco.com/">', f'<meta property="og:url" content="https://ourmoonsco.com{page}">'),
]

def builder(partner_legend, name_label, bday_label, born_label, you, them):
    """The 'You' and partner fieldsets, with example details."""
    return [
        ('for="n1">Your name<input id="n1" type="text" maxlength="20" value="Amanda"', f'for="n1">Your name<input id="n1" type="text" maxlength="20" value="{you[0]}"'),
        ('for="a">Your birthday<input id="a" type="date" min="1900-01-01" max="2100-12-31" value="1994-06-12">', f'for="a">Your birthday<input id="a" type="date" min="1900-01-01" max="2100-12-31" value="{you[1]}">'),
        ('<input id="pa" type="text" list="dl-pa" autocomplete="off" maxlength="60" placeholder="Start typing a city" value="Adelaide, South Australia, Australia"',
         f'<input id="pa" type="text" list="dl-pa" autocomplete="off" maxlength="60" placeholder="Start typing a city" value="{you[2]}"'),
        ('<legend>Him</legend>', f'<legend>{partner_legend}</legend>'),
        ('for="n2">His name<input id="n2" type="text" maxlength="20" value="Josh">', f'for="n2">{name_label}<input id="n2" type="text" maxlength="20" value="{them[0]}">'),
        ('for="b">His birthday<input id="b" type="date" min="1900-01-01" max="2100-12-31" value="1992-09-03">', f'for="b">{bday_label}<input id="b" type="date" min="1900-01-01" max="2100-12-31" value="{them[1]}">'),
        ('for="pb">Where he was born<input id="pb" type="text" list="dl-pb" autocomplete="off" maxlength="60" placeholder="Start typing a city" value="Toronto, Ontario, Canada"',
         f'for="pb">{born_label}<input id="pb" type="text" list="dl-pb" autocomplete="off" maxlength="60" placeholder="Start typing a city" value="{them[2]}"'),
    ]

PAGES = {
    # Men buying for her: status, certainty, speed. Show her reaction, remove the guesswork.
    'for-her.html': [
        ('<body data-partner="Him" data-page="/">', '<body data-partner="Her" data-page="/for-her">'),
        *COMMON_META('/for-her', 'Our Moons · The gift she’ll keep forever',
                     'A personalised print of the moon the night she was born, the night you were born and the night you met, calculated from the real sky. Free worldwide shipping over $99.'),
        ('<h1 id="hero-title">The universe kept a record of <em>the night you met.</em></h1>',
         '<h1 id="hero-title">Prove you remember <em>the night you met.</em></h1>'),
        ('<p class="lead">Your birth moon. His. And the one that rose the night you met, calculated from the real sky over each city. Three skies, one story, kept for good.</p>',
         '<p class="lead">Her birth moon. Yours. And the one that rose the night you met, calculated from the real sky over each city. Three skies, one story, on her wall for good.</p>'),
        ('<div class="eyebrow">For the man who has everything</div>', '<div class="eyebrow">Skip the guesswork</div>'),
        ("<h2 class=\"h2\" id=\"why-title\">He's impossible to buy for. That's the point.</h2>",
         '<h2 class="h2" id="why-title">She’s had flowers. She’s had perfume.</h2>'),
        ("<p class=\"lead\">He says he doesn't need anything. He's right. Anything in a shop, he could buy himself. What he can't buy is the night it all started.</p>",
         '<p class="lead">She’s never had the night you met. The real sky over that city, her name next to yours, in a frame she’ll walk past every day.</p>'),
        ('<li>Three real skies: your birth, his, and the night you met</li>', '<li>Three real skies: her birth, yours, and the night you met</li>'),
        *builder('Her', 'Her name', 'Her birthday', 'Where she was born',
                 ('Josh', '1992-09-03', 'Toronto, Ontario, Canada'), ('Amanda', '1994-06-12', 'Adelaide, South Australia, Australia')),
        ('<div class="card"><h3>His moon</h3><p>The sky the night he arrived. Somewhere out there, the other half of your story was just beginning.</p></div>',
         '<div class="card"><h3>Her moon</h3><p>The sky the night she arrived. Somewhere out there, the other half of your story was just beginning.</p></div>'),
        ('<h2 class="h2" id="gift-title">The gift that makes him go quiet</h2>', '<h2 class="h2" id="gift-title">The gift she’ll show everyone</h2>'),
        ('<li><strong>He unwraps it and sees his name.</strong> Next to yours, in gold.</li>', '<li><strong>She unwraps it and sees her name.</strong> Next to yours, in gold.</li>'),
        ('<li><strong>He reads the dates. Then the cities.</strong> His birthday. Yours. The night you met.</li>', '<li><strong>She reads the dates. Then the cities.</strong> Her birthday. Yours. The night you met.</li>'),
        ('<li><strong>He goes quiet.</strong> Because he knows exactly which night that was, and he can see the moon that was in the sky.</li>',
         '<li><strong>She goes quiet. Then she reaches for her phone.</strong> Because she knows exactly which night that was, and now everyone will too.</li>'),
        ('<p class="lead">Then you hand him the reading, and you both find out why it worked.</p>', '<p class="lead">Then you hand her the reading, and you both find out why it worked.</p>'),
        ('<p>Yours and his, and where you were each born.', '<p>Hers and yours, and where you were each born.'),
        ('<strong>It\'s still on the wall.</strong> And someone still stops to read the dates.', '<strong>It\'s still on the wall.</strong> And she still stops to read the dates.'),
        ("<summary>He's not into astrology. Will he still love it?</summary><p>Yes. The print is pure astronomy: the real moon over each city on each night, the same way an observatory would calculate it. The moon reading is a bonus you can read together, or not.</p>",
         '<summary>Will she actually love it?</summary><p>It’s personal in a way nothing from a shop can be: her name, your story, and the real moon over each city on each night. You see the whole thing before you order, so there’s no guessing.</p>'),
    ],
    # Gender-neutral: couples of any kind, and couples buying for their own home.
    'for-us.html': [
        ('<body data-partner="Him" data-page="/">', '<body data-partner="Your partner" data-page="/for-us">'),
        *COMMON_META('/for-us', 'Our Moons · Three moons, one story',
                     'A personalised print of the moon the night you were each born and the night you met, calculated from the real sky over each city. Free worldwide shipping over $99.'),
        ('<p class="lead">Your birth moon. His. And the one that rose the night you met, calculated from the real sky over each city. Three skies, one story, kept for good.</p>',
         '<p class="lead">Your two birth moons, and the one that rose the night you met, calculated from the real sky over each city. Three skies, one story, kept for good.</p>'),
        ('<div class="eyebrow">For the man who has everything</div>', '<div class="eyebrow">For the person who has everything</div>'),
        ("<h2 class=\"h2\" id=\"why-title\">He's impossible to buy for. That's the point.</h2>",
         '<h2 class="h2" id="why-title">Some things you can’t buy in a shop.</h2>'),
        ("<p class=\"lead\">He says he doesn't need anything. He's right. Anything in a shop, he could buy himself. What he can't buy is the night it all started.</p>",
         '<p class="lead">The night you met is one of them. Until now, it only lived in the story you tell. Now it can live on your wall.</p>'),
        ('<li>Three real skies: your birth, his, and the night you met</li>', '<li>Three real skies: both your births, and the night you met</li>'),
        *builder('Your partner', 'Their name', 'Their birthday', 'Where they were born',
                 ('Alex', '1994-06-12', 'Adelaide, South Australia, Australia'), ('Sam', '1992-09-03', 'Toronto, Ontario, Canada')),
        ('<div class="card"><h3>His moon</h3><p>The sky the night he arrived. Somewhere out there, the other half of your story was just beginning.</p></div>',
         '<div class="card"><h3>Their moon</h3><p>The sky the night they arrived. Somewhere out there, the other half of your story was just beginning.</p></div>'),
        ('<h2 class="h2" id="gift-title">The gift that makes him go quiet</h2>', '<h2 class="h2" id="gift-title">The gift that stops the room</h2>'),
        ('<li><strong>He unwraps it and sees his name.</strong> Next to yours, in gold.</li>', '<li><strong>They unwrap it and see their name.</strong> Next to yours, in gold.</li>'),
        ('<li><strong>He reads the dates. Then the cities.</strong> His birthday. Yours. The night you met.</li>', '<li><strong>They read the dates. Then the cities.</strong> Their birthday. Yours. The night you met.</li>'),
        ('<li><strong>He goes quiet.</strong> Because he knows exactly which night that was, and he can see the moon that was in the sky.</li>',
         '<li><strong>The room goes quiet.</strong> Because you both know exactly which night that was, and now you can see the moon that was in the sky.</li>'),
        ('<p class="lead">Then you hand him the reading, and you both find out why it worked.</p>', '<p class="lead">Then you read the moon reading together, and find out why it worked.</p>'),
        ('<p>Yours and his, and where you were each born.', '<p>Both of yours, and where you were each born.'),
        ("<summary>He's not into astrology. Will he still love it?</summary><p>Yes. The print is pure astronomy: the real moon over each city on each night, the same way an observatory would calculate it. The moon reading is a bonus you can read together, or not.</p>",
         '<summary>We’re not into astrology. Is this still for us?</summary><p>Yes. The print is pure astronomy: the real moon over each city on each night, the same way an observatory would calculate it. The moon reading is a bonus you can read together, or not.</p>'),
    ],
}

ok = True
for name, pairs in PAGES.items():
    out = SRC
    for old, new in pairs:
        n = out.count(old)
        if n != 1:
            print(f'{name}: expected 1 match, found {n}: {old[:90]}', file=sys.stderr); ok = False; continue
        out = out.replace(old, new)
    (ROOT / name).write_text(out)
    print('wrote', name)
sys.exit(0 if ok else 1)
