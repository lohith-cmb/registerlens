# RegisterLens

**Wrong answer, or wrong register?**

RegisterLens is a static, offline-capable, zero-backend diagnostic web app built for the **ConstructEd 2026 (Understand and Diagnose)** track. Its job is focused: take a student's missed math word problem and step down the language load across three register tiers without revealing the answer, separating:

1. **Mastered (`H`)**: Solved directly in formal textbook register.
2. **Syntax Load (`S`)**: Solved once nested textbook clauses are split into short sentences using the same formal vocabulary.
3. **Register Mismatch (`L`)**: Solved once rephrased into everyday spoken register.
4. **Conceptual Gap (`Gap`)**: Still missed in spoken register, triggering a procedural hint-only scaffold (never revealing the computed answer) plus one retry.

## Architecture & Zero-Data Privacy

- **Zero backend, zero databases, zero login, zero paid LLM APIs.**
- Plain HTML, CSS, Vanilla JavaScript, JSON language packs, and a Service Worker (`sw.js`) for offline use on low-end phones.
- **DPDP Act / Rules 2025 Alignment:** Designed around India's child-data safeguards (enforced May 13, 2027, up to Rs. 200 crore ceiling for Section 9 violations) by collecting zero personal data (no names, student IDs, cookies, or tracking logs). CSV exports use a random 4-character hex code (`S-XXXX`) generated in memory per session and date-only timestamps (`YYYY-MM-DD`).

## Repository Structure

```text
registerlens/
├── index.html                  # App shell (all 5 views toggled in JS)
├── styles.css                  # Responsive mobile-first CSS + RTL rules
├── app.js                      # Pack loader, 3-stage state machine, CSV export
├── sw.js                       # Service Worker caching core assets + JSON packs
├── manifest.webmanifest        # Installable PWA metadata
├── icon.svg                    # Offline-ready vector app icon
├── packs/
│   ├── index.json              # Registry listing available packs + review status
│   ├── ta-math-g5-8.json       # Flagship: 10 paired Tamil items (Centamil -> Koduntamil)
│   ├── en-aae-demo.json        # Judge demo: 3 English items (Formal vs. AAE-consistent)
│   └── ar-msa-demo.json        # RTL demo: 3 Arabic items (MSA vs. Spoken)
├── schema/
│   └── pack.schema.json        # JSON Schema contract for community packs
└── README.md                   # Problem framing, deployment, citations, AI disclosure
```

## Deploy Free as a Public Website (No Gemini Link)

### Option A: GitHub Pages (Free, Clean URL like `https://yourusername.github.io/registerlens/`)
1. Create a free account on [github.com](https://github.com) and create a new public repository named `registerlens`.
2. Click **Add file -> Upload files** and upload all files inside this `registerlens/` folder (keeping the `packs/` and `schema/` folders intact).
3. Commit the files to the `main` branch.
4. Go to **Settings -> Pages**. Under **Build and deployment**, set **Source** to `Deploy from a branch`, select `main` and `/ (root)`, and click **Save**.
5. Within 1-2 minutes, your public website is live at `https://yourusername.github.io/registerlens/`.

### Option B: Vercel (Free, Clean URL like `https://registerlens.vercel.app`)
1. Push this folder to GitHub (or install Vercel CLI and run `vercel` inside the `registerlens/` folder).
2. On [vercel.com](https://vercel.com), import the repository with Framework Preset set to **Other** (static site) and click **Deploy**.

### Option C: Netlify Drop (Fastest, No Git Needed)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop the unzipped `registerlens/` folder directly into the browser window.
3. Rename your site under **Site configuration -> Change site name** to get a clean URL like `https://registerlens.netlify.app`.

### Local Testing
Because browsers block `fetch()` and Service Workers on `file://` URLs, test locally with:
```bash
cd registerlens
python3 -m http.server 8000
```
Then open `http://localhost:8000` in your browser.

## Evidence & Citations

- **ASER 2024 (Tamil Nadu)** on foundational literacy and numeracy gaps.
- **Subramanian & Arulmani (July 2026)** on Tamil diglossia (Centamil vs. Koduntamil) in classroom assessments.
- **Bastani et al. (PNAS, June 25, 2025)** demonstrating why hint-guarded scaffolding preserves unassisted exam performance where answer-giving tutors harm it.
- **Terry et al. (2022) via Rhodes et al. (Educational Assessment, July 2024)** on dialect-aware assessment wording (AAE demo).
- **Saiegh-Haddad & Spolsky (2014)** on Arabic diglossic lexical distance (MSA vs. Spoken RTL demo).
- **UDISE+ 2025-26** on school infrastructure and low-end device realities.
- **India DPDP Act / Rules 2025** on child-data privacy obligations.

## Disclaimer & AI-Assistance Disclosure

- RegisterLens is a diagnostic research prototype, not a clinical or Specific Learning Disability (SLD) screening tool. Orthographic distractor signals are secondary because text-only MCQs cannot replace read-aloud decoding assessment.
- Consistent with ConstructEd 2026 policy, generative AI tools assisted with code scaffolding, schema drafting, and initial demo item wording. All math solutions, state transitions, and privacy controls were verified manually, and draft packs are explicitly flagged for native educator review.
