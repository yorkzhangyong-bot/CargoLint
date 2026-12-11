# CargoLint UI mockup (visual reference for item 33, stage 2)

Live, clickable version: https://claude.ai/artifact/XNxnWqeYvpR8BXeZRzh3PR

- `check-shipment.dc.html` - the clerk's check screen (one-scroll detail panel, polished style).
- `admin.dc.html` - the Admin screen.

These are Design-canvas source files: HTML with `{{holes}}`, `<sc-for>`/`<sc-if>` and a
`class Component` block holding the sample data and click behaviour. Read them for layout,
colours, spacing, copy and states; they are not React code and do not run on their own.

Style: Inter (+ Noto Sans SC), background #F6F7FB, cards #FFFFFF with border #ECEDF3,
radius 16px (cards) / 8px (controls), accent #4F46E5 (indigo), text #09090B / #52525B / #71717A,
status chips: auto-accepted green, review amber, ask shipper blue, accepted dark green.

Sample data only. Not in today's backend (leave out of stage 2): "Understood as",
GRI basis tags, Key fact, per-line origin.
