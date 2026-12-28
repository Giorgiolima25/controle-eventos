// Armazenamento local para uma única instalação no navegador.
// Os métodos abaixo preservam a interface usada pela aplicação original.
const STORAGE_KEY = 'gestao_eventos_dados_v1';
const ONE_TIME_RESET_KEY = 'gestao_eventos_reset_cadastro_catalogo_2026_12_28';

// Limpeza pontual solicitada: remove a base do navegador uma única vez em cada origem.
// As configurações do painel, senhas, logo e dados da empresa usam chaves separadas.
try {
  if (localStorage.getItem(ONE_TIME_RESET_KEY) !== 'feito') {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(ONE_TIME_RESET_KEY, 'feito');
  }
} catch {
  // O app pode continuar sem armazenamento persistente quando o navegador o bloqueia.
}

type Row = Record<string, any>;
type Result = { data: any; error: null };

const readStore = (): Record<string, Row[]> => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const store: Record<string, Row[]> = raw ? JSON.parse(raw) : {};
    const legacyIdentificationField = 'identifica\u00c3\u00a7\u00c3\u00a3o';
    let migrated = false;

    for (const customer of store.cadastro || []) {
      if (Object.prototype.hasOwnProperty.call(customer, legacyIdentificationField)) {
        if (!Object.prototype.hasOwnProperty.call(customer, 'identificação')) {
          customer['identificação'] = customer[legacyIdentificationField];
        }
        delete customer[legacyIdentificationField];
        migrated = true;
      }
    }

    if (migrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return store;
  } catch {
    return {};
  }
};

const writeStore = (store: Record<string, Row[]>) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
};

const parseSelection = (selection: string) => {
  const joins: Array<{ table: string; alias: string; fields: string }> = [];
  const plain = selection.replace(/([\w-]+)(?:\(([^()]*)\))?/g, (match, table, fields) => {
    if (fields !== undefined) joins.push({ table, alias: table, fields });
    return fields !== undefined ? '' : match;
  });
  return { fields: plain.split(',').map((field) => field.trim()).filter(Boolean), joins };
};

class LocalQuery implements PromiseLike<Result> {
  private operation: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private selection = '*';
  private payload: Row[] = [];
  private filters: Array<(row: Row) => boolean> = [];
  private ordering: Array<{ column: string; ascending: boolean }> = [];
  private maxRows: number | null = null;
  private one = false;

  constructor(private table: string) {}

  select(fields = '*') { this.selection = fields; return this; }
  insert(rows: Row | Row[]) { this.operation = 'insert'; this.payload = Array.isArray(rows) ? rows : [rows]; return this; }
  update(row: Row) { this.operation = 'update'; this.payload = [row]; return this; }
  delete() { this.operation = 'delete'; return this; }
  eq(column: string, value: any) { this.filters.push((row) => row[column] === value); return this; }
  neq(column: string, value: any) { this.filters.push((row) => row[column] !== value); return this; }
  in(column: string, values: any[]) { this.filters.push((row) => values.includes(row[column])); return this; }
  match(values: Row) { Object.entries(values).forEach(([key, value]) => this.eq(key, value)); return this; }
  order(column: string, options: { ascending?: boolean } = {}) { this.ordering.push({ column, ascending: options.ascending !== false }); return this; }
  limit(count: number) { this.maxRows = count; return this; }
  single() { this.one = true; return this; }

  private project(row: Row, store: Record<string, Row[]>) {
    const { fields, joins } = parseSelection(this.selection);
    const result: Row = fields.includes('*') || !fields.length ? { ...row } : Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]]));
    for (const join of joins) {
      if (join.table === 'cadastro') {
        const related = (store.cadastro || []).find((item) => item.id === row.cliente_id);
        result[join.alias] = related ? (join.fields === '*' ? { ...related } : Object.fromEntries(join.fields.split(',').map((key) => key.trim()).filter((key) => key in related).map((key) => [key, related[key]]))) : null;
      } else if (join.table === 'estoque') {
        const related = (store.estoque || []).find((item) => item.id === row.estoque_id || item.item === row.item);
        result[join.alias] = related ? (join.fields === '*' ? { ...related } : Object.fromEntries(join.fields.split(',').map((key) => key.trim()).filter((key) => key in related).map((key) => [key, related[key]]))) : null;
      } else {
        result[join.alias] = (store[join.table] || []).filter((item) => item.orcamento_id === row.id);
      }
    }
    return result;
  }

  private execute(): Result {
    const store = readStore();
    const rows = store[this.table] || [];
    let affected: Row[] = [];
    if (this.operation === 'insert') {
      affected = this.payload.map((item) => {
        const id = item.id ?? ((rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0)) + 1);
        const created = { created_at: new Date().toISOString(), ...item, id };
        rows.push(created);
        return created;
      });
      store[this.table] = rows;
      writeStore(store);
    } else if (this.operation === 'update') {
      affected = rows.filter((row) => this.filters.every((test) => test(row)));
      affected.forEach((row) => Object.assign(row, this.payload[0]));
      writeStore(store);
    } else if (this.operation === 'delete') {
      affected = rows.filter((row) => this.filters.every((test) => test(row)));
      store[this.table] = rows.filter((row) => !this.filters.every((test) => test(row)));
      writeStore(store);
    } else {
      affected = rows.filter((row) => this.filters.every((test) => test(row)));
    }
    for (const order of [...this.ordering].reverse()) {
      affected.sort((a, b) => String(a[order.column] ?? '').localeCompare(String(b[order.column] ?? ''), 'pt-BR', { numeric: true }) * (order.ascending ? 1 : -1));
    }
    if (this.maxRows !== null) affected = affected.slice(0, this.maxRows);
    const data = affected.map((row) => this.project(row, store));
    return { data: this.one ? (data[0] ?? null) : data, error: null };
  }

  then<TResult1 = Result, TResult2 = never>(onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null) {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

// Presença entre dispositivos precisa de servidor e foi desativada nesta cópia.
const offlineChannel = {
  on() { return this; },
  subscribe() { return this; },
  track() { return Promise.resolve(); },
  untrack() { return Promise.resolve(); },
  presenceState() { return {}; }
};

export const db = {
  from: (table: string) => new LocalQuery(table),
  channel: () => offlineChannel,
  removeChannel: () => Promise.resolve('ok')
};


