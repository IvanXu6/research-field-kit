/* A tiny paged component model and its local request handler.
   This file has no dependency on the verifier. It knows neither case names nor expected lists. */
export class Grid {
  constructor({rows, checked, pageSize, page, filter, source}) {
    this.rows = rows;
    this.pageSize = pageSize;
    this.page = page;
    this.filter = filter;
    this.selection = new Set();
    if (source === 'restored') {
      this.selection = new Set(checked);
    } else {
      for (const key of checked) this.toggle(key, true);
    }
  }
  get results() {
    return this.rows.filter(row => this.filter === 'all' || row.match);
  }
  get visible() {
    const start = (this.page - 1) * this.pageSize;
    return this.results.slice(start, start + this.pageSize);
  }
  toggle(key, checked) {
    const row = this.rows.find(r => r.id === key);
    if (!row || row.locked) return;
    if (checked) this.selection.add(key);
    else this.selection.delete(key);
  }
  export() {
    return this.results.filter(r => this.selection.has(r.id)).map(r => r.id);
  }
  perform(action, replacePage = false) {
    switch (action) {
      case 'selectPage':
        if (replacePage) this.selection.clear();
        for (const row of this.visible) this.toggle(row.id, true);
        break;
      case 'selectHeader':
        for (const row of this.visible) this.toggle(row.id, true);
        break;
      case 'uncheckHeader':
        for (const row of this.visible) this.toggle(row.id, false);
        break;
      case 'nextPage': this.page++; break;
      case 'applyFilter': this.filter = 'match'; this.page = 1; break;
      case 'export': return this.export();
      default: throw Error('Unknown action');
    }
    return Array.from(this.selection);
  }
  // Serialize the actual payload before a network API would be called.
  prepare(ids, byPosition) {
    const payload = new URLSearchParams();
    for (const id of ids) {
      if (byPosition) payload.append('position', String(this.rows.findIndex(r=>r.id===id)));
      else payload.append('id', id);
    }
    return payload.toString();
  }
}

// A local receiver, with an extra row movement between rendering and submitting.
export function preview(rows, body) {
  const after = rows.slice(1).concat(rows.slice(0, 1));
  return [...new URLSearchParams(body)].map(([key, value]) => {
    const row = key === 'position' ? after[Number(value)] : after.find(r=>r.id===value);
    return row?.id ?? 'unknown';
  });
}
