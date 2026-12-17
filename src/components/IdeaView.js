// One idea across places (TRIAL): every instance as a tile of one form (picture, place and
// climate, the words that show it, or our one-line reason when nobody said it), so
// the eye compares without reading. Nothing is shown to say that nothing was said; what a
// film leaves open about a feature stays on the feature's own page. No written summary:
// across many places, grouping the tiles by computed facts scales and a paragraph does not.
//
// A pattern page (an idea from data/patterns.json) adds the book's problem and solution,
// credited and linked as its licence asks; the places that depart from it, each with the
// reason the film gives and that reason's doubt; its neighbours in the network, those
// followed somewhere first; and for a pattern about the sun's path, the sun card at each
// place beside the reader's own latitude. No film time is printed anywhere on these
// pages: a play mark plays the film, and its time is in the mark's title.
import { computed, onMounted, ref } from 'vue';
import { formatTime } from '../lib/format.js';
import { ideaLink, featureLink, momentLink } from '../lib/ideas.js';
import SunCard from './SunCard.js';

// The page's own stylesheet, so the trial adds a file instead of editing style.css.
function useStylesheet() {
  if (document.querySelector('link[data-ideas]')) return;
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'src/ideas.css' });
  link.dataset.ideas = '';
  document.head.append(link);
}


function plural(n, one, many = `${one}s`) { return `${n} ${n === 1 ? one : many}`; }
const tip = (seconds) => `Plays the film at ${formatTime(seconds)}`;
// The words said at a moment, cut to a quotable length; the whole run is in the title.
function excerpt(words, n = 28) {
  const w = (words ?? '').split(' ');
  return w.length > n ? `${w.slice(0, n).join(' ')} …` : words;
}
// A place as a reader would name it in a list: the catalogue title up to its first comma.
const shortTitle = (title) => (title ?? '').split(',')[0];

export default {
  name: 'IdeaView',
  components: { SunCard },
  props: {
    idea: { type: Object, required: true },
    others: { type: Array, default: () => [] },
  },
  setup(props) {
    onMounted(useStylesheet);
    const c = computed(() => props.idea.computed);
    const isPattern = computed(() => props.idea.kind === 'pattern');
    const placeByFilm = computed(() => Object.fromEntries(c.value.places.map((p) => [p.film, p])));
    const stanceOf = (r) => r.assignment?.stance ?? 'follows';
    // On a pattern page the instance table holds what follows it; departures have their own block.
    const followRows = computed(() => (isPattern.value ? c.value.instances.filter((r) => stanceOf(r) !== 'departs') : c.value.instances));
    const departRows = computed(() => (isPattern.value ? c.value.instances.filter((r) => stanceOf(r) === 'departs') : []));

    // The section headings are the counts, said the way a reader would say them.
    const placesOf = (rows) => new Set(rows.map((r) => r.film)).size;
    const followHeading = computed(() => (isPattern.value
      ? `Followed at ${plural(placesOf(followRows.value), 'place')}`
      : `Found at ${plural(placesOf(followRows.value), 'place')}`));
    const departHeading = computed(() => `Departed from at ${plural(placesOf(departRows.value), 'place')}`);
    // Where a row's place is and what its climate is, in one line under the picture.
    const placeLine = (film) => {
      const p = placeByFilm.value[film];
      if (!p) return '';
      return [p.where, p.derived?.climate?.name, p.film_year && `filmed ${p.film_year}`].filter(Boolean).join(' · ');
    };
    // The evidence a tile shows: the basis of the assignment, then the owner's stated reasons,
    // each once, at most three. Claims about other things the feature also does stay off.
    const evidenceOf = (r) => {
      const out = [], seen = new Set();
      for (const b of Array.isArray(r.assignment?.basis) ? r.assignment.basis : []) {
        if (b.claim && !seen.has(b.claim.id)) { seen.add(b.claim.id); out.push({ quote: b.claim.text, by: b.claim.by, at: b.claim.at, doubt: b.claim.doubt }); }
        else if (b.at != null) out.push({ quote: excerpt(b.words, 30), full: b.words, at: b.at });
      }
      for (const cl of r.claims) if (cl.kind_group === 'why' && !seen.has(cl.id)) { seen.add(cl.id); out.push({ quote: cl.text, by: cl.by, at: cl.at, doubt: cl.doubt }); }
      if (!isPattern.value && !out.length) for (const cl of r.claims.slice(0, 1)) out.push({ quote: cl.text, by: cl.by, at: cl.at, doubt: cl.doubt });
      return out.slice(0, 3);
    };

    const proposedAliases = computed(() => (props.idea.aliases ?? []).filter((a) => a.status !== 'rejected'));
    const lineage = computed(() => (props.idea.lineage ?? []).filter((l) => l.status !== 'rejected'));
    const gloss = computed(() => (props.idea.gloss && props.idea.gloss.status !== 'rejected' ? props.idea.gloss : null));
    const titleOf = (film) => placeByFilm.value[film]?.title ?? film;
    const candidate = (id) => { const [film, feature] = id.split('/'); return { film, feature, href: featureLink(film, feature) }; };

    // The network, as two lists: neighbours some film follows first, the rest in one quiet line.
    const neighbours = computed(() => {
      const n = props.idea.neighbours;
      if (!n) return null;
      const both = new Set(n.above.map((x) => x.id).filter((id) => n.below.some((y) => y.id === id)));
      const side = (items) => ({ shown: items.filter((x) => x.places.length), quiet: items.filter((x) => !x.places.length), both });
      return { above: side(n.above), below: side(n.below), mutual: both };
    });
    // A pattern neighbour's link: our own idea page when one exists, else its chapter on patternlanguage.cc.
    const patternUrl = (x) => x.url || `https://patternlanguage.cc/Patterns/${encodeURIComponent(String(x.name ?? '').trim().replace(/\s+/g, '-'))}-(${x.number})`;
    const patternHref = (x) => (x.page ? ideaLink(x.id) : patternUrl(x));
    const placeTarget = (p) => (p.features?.length === 1 ? featureLink(p.film, p.features[0]) : `?property=${encodeURIComponent(p.film)}`);

    // The places where this pattern and a neighbour are both followed strongly, by place.
    const pairs = computed(() => {
      if (!neighbours.value) return [];
      const byPlace = new Map();
      for (const x of [...neighbours.value.above.shown, ...neighbours.value.below.shown]) {
        for (const b of x.both_here) {
          const row = byPlace.get(b.film) ?? { film: b.film, title: b.title, items: [] };
          if (!row.items.some((it) => it.id === x.id)) row.items.push(x);
          byPlace.set(b.film, row);
        }
      }
      return [...byPlace.values()].sort((a, b) => b.items.length - a.items.length);
    });

    // Split Alexander's problem/solution prose into plain text and clickable "Name (N)" pattern mentions.
    const neighbourByNumber = computed(() => {
      const m = new Map();
      const n = props.idea.neighbours;
      if (n) for (const x of [...(n.above ?? []), ...(n.below ?? [])]) m.set(Number(x.number), x);
      return m;
    });
    const linkPatternText = (text) => {
      if (!text) return [];
      const out = [], re = /([A-Z][A-Za-z'’ -]{2,50}?)\s+\((\d{1,3})\)/g;
      let last = 0, m;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) out.push({ text: text.slice(last, m.index) });
        const num = Number(m[2]), known = neighbourByNumber.value.get(num);
        const name = known?.name ?? m[1].trim();
        out.push({ text: m[0], href: known?.page ? ideaLink(known.id) : (known?.url || patternUrl({ name, number: num })), external: !known?.page });
        last = re.lastIndex;
      }
      if (last < text.length) out.push({ text: text.slice(last) });
      return out;
    };

    // The sun card at each place that follows an orientation pattern; it needs the place's catalogue.
    const sunPlaces = ref([]);
    onMounted(async () => {
      if (!props.idea.pattern?.orientation) return;
      try {
        const collection = await (await fetch('data/collection.json')).json();
        const films = [...new Set(followRows.value.map((r) => r.film))];
        sunPlaces.value = (await Promise.all(films.map(async (film) => {
          const entry = collection.properties.find((p) => p.id === film);
          if (!entry) return null;
          const catalogue = await (await fetch(entry.catalogue)).json();
          return { film, catalogue, feature: catalogue.features.find((f) => f.id === followRows.value.find((r) => r.film === film).feature) ?? null };
        }))).filter(Boolean);
      } catch { sunPlaces.value = []; }
    });
    const goTo = (film, feature) => { location.href = featureLink(film, feature); };

    return { c, isPattern, placeByFilm, followRows, departRows, followHeading, departHeading, placeLine, evidenceOf,
      proposedAliases, lineage, gloss, titleOf, candidate, neighbours, pairs, patternHref, placeTarget, linkPatternText, sunPlaces, goTo, excerpt, shortTitle, tip,
      ideaLink, featureLink, momentLink };
  },
  template: `
    <article class="idea">
      <nav class="crumbs"><a href="./">All places</a><span>›</span>{{ isPattern ? 'Patterns' : 'Ideas across places' }}</nav>
      <header class="idea-head">
        <h1>{{ idea.title }}</h1>
        <p v-if="isPattern" class="idea-of">Pattern {{ idea.pattern.number }}, <i>A Pattern Language</i></p>
        <p v-else-if="idea.term_group" class="idea-of">A {{ idea.term_group }} term</p>
        <blockquote v-if="isPattern" class="pattern-text">
          <p class="problem"><template v-for="(part, i) in linkPatternText(idea.pattern.problem)" :key="i"><a v-if="part.href" :href="part.href" :target="part.external ? '_blank' : null" :rel="part.external ? 'noopener noreferrer' : null" :class="{ ext: part.external }">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
          <p class="solution"><span class="therefore">Therefore:</span> <template v-for="(part, i) in linkPatternText(idea.pattern.solution)" :key="i"><a v-if="part.href" :href="part.href" :target="part.external ? '_blank' : null" :rel="part.external ? 'noopener noreferrer' : null" :class="{ ext: part.external }">{{ part.text }}</a><template v-else>{{ part.text }}</template></template></p>
          <footer class="credit">Christopher Alexander et al., 1977, p. {{ idea.pattern.page }} · via <a :href="idea.pattern.via">patternlanguage.cc</a>, <a :href="idea.pattern.licence_url">non-commercial licence</a> · <a :href="idea.pattern.url">whole pattern</a></footer>
        </blockquote>
        <p v-if="gloss && !isPattern" class="idea-gloss">{{ gloss.text }} <a class="moment play" :href="momentLink(gloss.evidence.film, gloss.evidence.at)" :title="tip(gloss.evidence.at)" :aria-label="tip(gloss.evidence.at)">▸</a> <span v-if="gloss.status === 'proposed'" class="proposed">proposed</span></p>
      </header>


      <section v-if="followRows.length" class="idea-instances">
        <h2>{{ followHeading }}</h2>
        <ol class="tiles">
          <li v-for="r in followRows" :key="r.id" class="tile">
            <a class="pic" :href="featureLink(r.film, r.feature)"><img v-if="r.thumbnail" :src="$img(r.thumbnail, 'thumb')" alt=""></a>
            <h3><a :href="featureLink(r.film, r.feature)">{{ r.title }}</a></h3>
            <p class="where"><a :href="placeByFilm[r.film]?.link">{{ shortTitle(titleOf(r.film)) }}</a> · {{ placeLine(r.film) }}<span v-if="r.evidence_status === 'spoken_only'" class="only"> · only said, not shown</span></p>
            <p v-if="r.assignment?.why && !evidenceOf(r).length" class="why">{{ r.assignment.why }}</p>
            <ul v-if="evidenceOf(r).length" class="said">
              <li v-for="(e, i) in evidenceOf(r)" :key="i"><q :title="e.full">{{ e.quote }}</q> <span v-if="e.by" class="who">{{ e.by }}</span> <a v-if="e.at != null" class="moment play" :href="momentLink(r.film, e.at)" :title="tip(e.at)" :aria-label="tip(e.at)">▸</a><small v-if="e.doubt" class="doubt">{{ e.doubt }}</small></li>
            </ul>
            <p v-for="cl in r.figures" :key="cl.id" class="figure">{{ cl.text }} <a v-if="cl.at != null" class="moment play" :href="momentLink(r.film, cl.at)" :title="tip(cl.at)" :aria-label="tip(cl.at)">▸</a></p>
          </li>
        </ol>
      </section>

      <section v-if="departRows.length" class="idea-departures">
        <h2>{{ departHeading }}</h2>
        <ol class="tiles">
          <li v-for="r in departRows" :key="r.id" class="tile">
            <a class="pic" :href="featureLink(r.film, r.feature)"><img v-if="r.thumbnail" :src="$img(r.thumbnail, 'thumb')" alt=""></a>
            <h3><a :href="featureLink(r.film, r.feature)">{{ r.title }}</a></h3>
            <p class="where"><a :href="placeByFilm[r.film]?.link">{{ shortTitle(titleOf(r.film)) }}</a> · {{ placeLine(r.film) }}</p>
            <ul class="said because">
              <li v-for="(e, i) in evidenceOf(r)" :key="i"><q :title="e.full">{{ e.quote }}</q> <span v-if="e.by" class="who">{{ e.by }}</span> <a v-if="e.at != null" class="moment play" :href="momentLink(r.film, e.at)" :title="tip(e.at)" :aria-label="tip(e.at)">▸</a><small v-if="e.doubt" class="doubt">{{ e.doubt }}</small></li>
            </ul>
            <p v-if="r.assignment?.why && !evidenceOf(r).length" class="why">{{ r.assignment.why }}</p>
          </li>
        </ol>
      </section>

      <section v-if="sunPlaces.length" class="idea-sun">
        <h2>The sun at these places</h2>
        <div v-for="(s, i) in sunPlaces" :key="s.film" class="sun-place">
          <h3><a :href="featureLink(s.film, s.feature?.id ?? '')">{{ shortTitle(s.catalogue.title) }}</a></h3>
          <SunCard :catalogue="s.catalogue" :feature="s.feature" compact :folded="i > 0" @select="goTo(s.film, $event)" />
        </div>
      </section>

      <section v-if="neighbours" class="idea-network">
        <h2>Patterns around it</h2>
        <ul v-if="pairs.length" class="pairs">
          <li v-for="p in pairs" :key="p.film"><a :href="'?property=' + p.film">{{ shortTitle(p.title) }}</a> follows it together with <template v-for="(x, i) in p.items" :key="x.id"><template v-if="i">, </template><a :href="patternHref(x)" :target="x.page ? null : '_blank'" :rel="x.page ? null : 'noopener noreferrer'" :class="{ ext: !x.page }" :title="x.text[0]">{{ x.name }}</a></template>.</li>
        </ul>
        <div class="network">
          <div v-for="side in [{ key: 'above', label: 'Helps complete' }, { key: 'below', label: 'Completed by' }]" :key="side.key">
            <h3>{{ side.label }}</h3>
            <ul class="neighbours">
              <li v-for="x in neighbours[side.key].shown" :key="x.id">
                <span class="num">{{ x.number }}</span> <a :href="patternHref(x)" :target="x.page ? null : '_blank'" :rel="x.page ? null : 'noopener noreferrer'" :class="{ ext: !x.page }" :title="x.text[0]">{{ x.name }}</a>
                <small class="at"><template v-for="(p, i) in x.places" :key="p.film"><template v-if="i">, </template><a :href="placeTarget(p)" :class="{ both: x.both_here.some((b) => b.film === p.film) }">{{ shortTitle(p.title) }}</a></template></small>
              </li>
            </ul>
            <p v-if="neighbours[side.key].quiet.length" class="quiet">In no film yet: <template v-for="(x, i) in neighbours[side.key].quiet" :key="x.id"><template v-if="i">, </template><a :href="patternHref(x)" :target="x.page ? null : '_blank'" :rel="x.page ? null : 'noopener noreferrer'" :class="{ ext: !x.page }" :title="x.text[0]">{{ x.number }} {{ x.name }}</a></template>.</p>
          </div>
        </div>
      </section>

      <section v-if="lineage.length" class="idea-lineage">
        <h2>Where it comes from</h2>
        <ul class="lineage">
          <li v-for="(l, i) in lineage" :key="i"><b>{{ l.tradition }}</b> <q>{{ l.evidence.quote }}</q> <span class="who">{{ titleOf(l.evidence.film) }}</span> <a class="moment play" :href="momentLink(l.evidence.film, l.evidence.at)" :title="tip(l.evidence.at)" :aria-label="tip(l.evidence.at)">▸</a> <span v-if="l.status === 'proposed'" class="proposed">proposed</span></li>
        </ul>
      </section>

      <section v-if="proposedAliases.length" class="idea-aliases">
        <h2>Perhaps the same idea</h2>
        <ul>
          <li v-for="(a, i) in proposedAliases" :key="i"><b>{{ a.surface }}</b>: <template v-for="(id, j) in a.candidates" :key="id"><template v-if="j">, </template><a :href="candidate(id).href">{{ a.titles?.[id] ?? id }}</a></template> <span class="proposed">proposed</span></li>
        </ul>
      </section>

      <section v-if="others.length" class="idea-others">
        <h2>Other patterns and ideas</h2>
        <p><template v-for="(o, i) in others" :key="o.id"><template v-if="i"> · </template><a :href="ideaLink(o.id)">{{ o.pattern ? o.pattern.number + ' ' : '' }}{{ o.title }}</a> <small>{{ o.places }}</small></template></p>
      </section>
    </article>
  `,
};
