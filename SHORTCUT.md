# "Gym HQ Food" Shortcut — Cal AI → Apple Health → Gym HQ

The Shortcut reads the food entries Cal AI wrote to Apple Health over the last 8 days and copies them
to the clipboard as plain text. Gym HQ adds them up per day, shows a preview, and saves when you tap Save.
Nothing is uploaded anywhere. Action names can differ slightly between iOS versions.

## Build it once (manual, ~10 min)

1. Open **Shortcuts** → **+** → rename it **Gym HQ Food**.
2. Add **Text**. Type `gymhq-nutrition v1;days=8;exported=`, then insert the **Current Date** variable straight after it.
   Tap that variable → **Date Format: Custom** → `yyyy-MM-dd HH:mm`.
3. Add **Add to Variable**. Variable name: `Lines`.
4. Add **Find Health Samples**. Set **Type** to **Dietary Energy**.
   Tap **Add Filter** → **Start Date** → **is in the last** → **8 days**. Sort by Start Date, no limit.
   *(Optional: add another filter, **Source is Cal AI**, if another app also logs food to Health.)*
5. Add **Repeat with Each**. Its input should be the **Health Samples** from step 4.
6. Inside the repeat, add **Text** and build this line. Insert **Repeat Item**, tap it each time, and pick the property shown in brackets:
   `[Type];[Start Date];[Value];[Unit];[Source]`
   For **Start Date**, also set **Date Format: Custom** → `yyyy-MM-dd HH:mm`. The semicolons are typed.
7. Still inside the repeat, add **Add to Variable** → `Lines`.
8. Below **End Repeat**, add steps 4–7 again, three more times, with **Type** set to **Protein**, **Carbohydrates** and **Total Fat**.
   Add them as new actions rather than duplicating. Each **Repeat** must use the Health Samples from the **Find** directly above it.
9. After the last **End Repeat**, add **Combine Text**: combine `Lines` with **New Lines**.
10. Add **Copy to Clipboard** (input: Combined Text).
11. Optional: add **Show Notification** with "Food copied, open Gym HQ".
12. Tap ▶ once. iOS asks to let Shortcuts read Health data: **allow** Dietary Energy, Protein, Carbohydrates and Total Fat.
    If anything is missing later, go to Health app → your profile → **Apps** → **Shortcuts** and turn those types on.
13. Optional, for one tap: long-press the Shortcut → **Share** → **Add to Home Screen**, or add a Shortcuts widget.

The copied text looks like this:
```
gymhq-nutrition v1;days=8;exported=2026-12-03 21:15
Dietary Energy;2026-12-03 08:15;450;kcal;Cal AI
Protein;2026-12-03 08:15;32;g;Cal AI
```

## Each time (about 4 taps)

1. Run **Gym HQ Food**.
2. Open **Gym HQ** from its Home Screen icon → **Today** → **Paste from Shortcut** → iOS asks **Allow Paste** → allow.
3. Check the preview, then tap **Save**.

If the paste doesn't work, Gym HQ shows a box. Long-press it → **Paste** → **Preview**.

## How it behaves
- Days are the phone's local calendar days. The import covers the last **7 full days**, including today so far.
  The oldest, partly covered 8th day is ignored.
- Re-importing **replaces** that source's totals for those 7 days, so nothing is counted twice.
  An entry you edited or deleted in Cal AI shows as "updated" or "cleared" in the preview.
- A day with no entries is **not logged** (never 0). Protein, carbs and fat that Cal AI didn't write stay **unknown** ("–").
- **Mark complete** a day you logged fully. Averages use only complete days that have data, and say how many.

## Still to confirm on your phone
- Does Cal AI write Protein, Carbohydrates and Total Fat? The preview warns if any are missing.
- How do edits and deletions show up? Edit a meal in Cal AI, run the Shortcut again, and the preview should say "updated".
