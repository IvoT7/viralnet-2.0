import { describeCovidStore } from '../../test/covid-store.contract.js';
import { InMemoryCovidStore } from './covid.store.js';

describeCovidStore('In-memory', () => new InMemoryCovidStore());
