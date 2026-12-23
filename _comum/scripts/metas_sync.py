#!/usr/bin/env python3
"""Planilha "METAS Lola 2026" -> SQL para o Portal Lola (Compras/CMV).

Lê o JSON que a ferramenta do Google Sheets devolve para uma aba de mês
(get_values, intervalo A1:F60: colunas D = Dia, E = Executado, F = Meta) e
imprime um SQL que grava em lola_config, chave 'metas_dias:AAAA-MM':
  {"lidoEm": "...", "dup": [28, 29], "dias": {"2026-12-01": {"exec": 11768.0, "meta": 13333.33}, ...}}

Uso:  python3 metas_sync.py <arquivo.json> <AAAA-MM>
Dia repetido na aba: vale a última linha (e o dia vai para "dup").
"""
import calendar
import json
import re
import sys
from datetime import datetime, timezone


def money(s):
    s = str(s or "").strip()
    if not s:
        return None
    neg = s.startswith("-") or "-R$" in s.replace(" ", "")
    t = re.sub(r"[^0-9.,]", "", s)
    if not t:
        return None
    if "," in t:
        t = t.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", t):
        t = t.replace(".", "")
    try:
        v = float(t)
    except ValueError:
        return None
    return -v if neg else v


def parse(values, mes):
    ano, m = map(int, mes.split("-"))
    ultimo = calendar.monthrange(ano, m)[1]
    hi, cD, cE, cM = -1, 3, 4, 5
    for i, row in enumerate(values[:15]):
        low = [str(x or "").strip().lower() for x in row]
        if "dia" in low and "executado" in low and "meta" in low:
            hi, cD, cE, cM = i, low.index("dia"), low.index("executado"), low.index("meta")
            break
    dias, dup = {}, []
    for row in values[hi + 1:]:
        cel = lambda c: row[c] if c < len(row) else ""
        ds = str(cel(cD)).strip()
        mt = re.search(r"(\d{1,2})\s*\.?\s*$", ds)
        if not ds or not mt:
            continue
        dn = int(mt.group(1))
        if dn < 1 or dn > ultimo:
            continue
        iso = f"{mes}-{dn:02d}"
        ex, me = money(cel(cE)), money(cel(cM))
        if iso in dias and dn not in dup:
            dup.append(dn)
        dias[iso] = {"exec": ex if ex else None, "meta": me or 0}
    return {"lidoEm": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "dup": sorted(dup), "dias": dict(sorted(dias.items()))}


def main():
    arq, mes = sys.argv[1], sys.argv[2]
    data = json.load(open(arq, encoding="utf-8"))
    values = data.get("values", data) if isinstance(data, dict) else data
    res = parse(values, mes)
    val = json.dumps(res, ensure_ascii=False, separators=(",", ":")).replace("'", "''")
    key = f"metas_dias:{mes}"
    print(f"with up as (update lola_config set value='{val}' where key='{key}' returning key)\n"
          f"insert into lola_config (key, value) select '{key}', '{val}' where not exists (select 1 from up)\n"
          f"returning key")
    tot_e = sum(d["exec"] or 0 for d in res["dias"].values())
    tot_m = sum(d["meta"] for d in res["dias"].values())
    print(f"-- {len(res['dias'])} dias · executado {tot_e:,.2f} · meta {tot_m:,.2f} · repetidos {res['dup']}", file=sys.stderr)


if __name__ == "__main__":
    main()
