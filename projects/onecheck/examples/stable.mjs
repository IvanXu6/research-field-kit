import {Grid,preview} from './grid.mjs';

export default async function exercise({initial,action}) {
  const grid = new Grid(initial);
  const ids = grid.perform(action);
  const payload = grid.prepare(ids, false);
  return {ids, submitted:preview(grid.rows,payload)};
}
