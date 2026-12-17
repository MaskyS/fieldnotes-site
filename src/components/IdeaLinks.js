// On a feature page (TRIAL): the ideas this feature is an instance of that other places
// share, as one quiet line each, leading to the idea page (scripts/build_ideas.py):
// terms, and the patterns of A Pattern Language the feature follows or departs from.
import { ref, watch } from 'vue';
import { loadIdeaIndex, ideasFor, ideaLink } from '../lib/ideas.js';

export default {
  name: 'IdeaLinks',
  props: {
    catalogue: { type: Object, required: true },
    feature: { type: Object, required: true },
  },
  setup(props) {
    const ideas = ref([]);
    watch(() => props.feature.id, async () => {
      const index = await loadIdeaIndex();
      ideas.value = ideasFor(index, props.catalogue.source.id, props.feature.id);
    }, { immediate: true });
    // A pattern is named as the book names it, with its number; a term as a word.
    const words = (i) => {
      const places = `${i.otherPlaces} other ${i.otherPlaces === 1 ? 'place' : 'places'}`;
      if (!i.pattern) return `Also in ${places}: ${i.title.toLowerCase()}`;
      const name = `pattern ${i.pattern.number}, ${i.pattern.name}`;
      const followers = `${i.followedElsewhere} other ${i.followedElsewhere === 1 ? 'place follows' : 'places follow'}`;
      return i.departs ? `Departs from ${name}, which ${followers}` : `Also in ${places}: ${name}`;
    };
    return { ideas, ideaLink, words };
  },
  template: `
    <template v-if="ideas.length">
      <h3>Across places</h3>
      <div class="links"><a v-for="i in ideas" :key="i.id" :href="ideaLink(i.id)">{{ words(i) }}</a></div>
    </template>
  `,
};
