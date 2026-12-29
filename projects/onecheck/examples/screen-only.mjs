import {Grid} from './grid.mjs';

export default function exercise({initial,action}) {
  const grid = new Grid(initial);
  return {ids:grid.perform(action)};
}
