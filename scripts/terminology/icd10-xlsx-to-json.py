# SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
# SPDX-License-Identifier: Apache-2.0
"""Converts an ICD-10 export of the Ministry of Health lookup (https://icd10.kcb.vn/, "Tải Excel")
into scripts/terminology/icd10-vn.json, the data file load-icd10-vn.mjs loads.

The export has the columns: Mã | Tên tiếng Việt | Tên tiếng Anh | Bộ mã.
Rows for chapters and blocks (such as "V01-V99") are headings, not diagnosis codes, and are left out.

Several exports can be given; they are merged, and a code found in more than one keeps its last names.

Usage: python3 scripts/terminology/icd10-xlsx-to-json.py <export.xlsx>... [output.json]
Requires openpyxl (pip install openpyxl).
"""

import json
import os
import re
import sys
from datetime import date

import openpyxl

CODE = re.compile(r"^[A-Z]\d{2}(\.\d{1,2})?$")


def main() -> None:
    sources = [a for a in sys.argv[1:] if a.lower().endswith(".xlsx")]
    outputs = [a for a in sys.argv[1:] if a.lower().endswith(".json")]
    if not sources:
        sys.exit(__doc__)
    output = outputs[0] if outputs else os.path.join(os.path.dirname(__file__), "icd10-vn.json")

    codes = {}
    skipped = []
    for source in sources:
        sheet = openpyxl.load_workbook(source, read_only=True).worksheets[0]
        rows = sheet.iter_rows(values_only=True)
        header = [str(h).strip() if h else "" for h in next(rows)]
        assert header[:4] == ["Mã", "Tên tiếng Việt", "Tên tiếng Anh", "Bộ mã"], f"Unexpected columns: {header}"
        for code, vi, en, code_set in rows:
            code = str(code or "").strip()
            if not CODE.match(code) or (code_set or "").strip() != "ICD-10":
                skipped.append(code)
                continue
            codes[code] = {"code": code, "vi": str(vi).strip(), **({"en": str(en).strip()} if en else {})}
    files = ", ".join(os.path.basename(s) for s in sources)

    data = {
        "title": "ICD-10 - Danh mục của Bộ Y tế (QĐ 4469/QĐ-BYT), bản trích",
        "version": "QĐ 4469/QĐ-BYT",
        "publisher": "Bộ Y tế",
        "description": (
            "Mã và tên bệnh tiếng Việt xuất từ trang tra cứu ICD-10 của Cục Quản lý Khám, chữa bệnh - "
            f"Bộ Y tế (https://icd10.kcb.vn/), tệp {files}."
        ),
        "source": {
            "url": "https://icd10.kcb.vn/",
            "files": [os.path.basename(s) for s in sources],
            "converted": date.today().isoformat(),
        },
        "codes": sorted(codes.values(), key=lambda c: c["code"]),
    }
    with open(output, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{len(codes)} codes written to {output}")
    if skipped:
        print(f"Left out {len(skipped)} rows that are not diagnosis codes: {', '.join(skipped)}")


if __name__ == "__main__":
    main()
