import {Grid,preview} from './grid.mjs';

export default function exercise({initial,action}) {
  const grid = new Grid(initial);
  const ids = grid.perform(action, true);
  return {ids, submitted:preview(grid.rows,grid.prepare(ids,false))};
}
