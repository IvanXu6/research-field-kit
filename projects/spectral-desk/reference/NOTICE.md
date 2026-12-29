# CIE standard observer · 标准观察者表

The source distribution contains no CIE table. Gray checks run without it. For spectrum calculations, obtain the unmodified [official CSV](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv) or explicitly run `node scripts/prepare.cjs --download`. The browser and CLI verify the SHA-256 listed in the [CIE metadata](https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv_metadata.json).

**Source and attribution**  
CIE 2019, *Colour-matching functions of CIE 1931 standard colorimetric observer*, International Commission on Illumination (CIE), Vienna, AT. [DOI 10.25039/CIE.DS.xvudnb9b](https://doi.org/10.25039/CIE.DS.xvudnb9b). [CIE dataset page](https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer), CIE 018:2019 Table 6. The 2° functions cover 360–830 nm at 1 nm intervals, 471 rows.

**Data license**  
[Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/) ([legal code](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)). The software's MIT license covers the project's code, documentation, original diagrams and synthetic fixtures. The CIE table keeps its own license. Credit the source, link to that license and indicate changes when sharing the data. Distribute adaptations of the data under the same terms. No endorsement by CIE is implied.

**Local outputs**  
`reference/CIE_xyz_1931_2deg.csv` is byte-for-byte original. `ready.html` contains a Base64 representation of those same bytes for local use. No wavelengths or values are changed. Both outputs are ignored by source control. Keep these data and this notice together if transferring the prepared version. For a code-only copy, exclude both generated files.

```text
SHA-256  fa663e3535a7e0763a745993a1f0a192eb0275ac46ad2d1befd7626841e713c1
```

**中文说明**  
标准表由国际照明委员会 CIE 提供，采用 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)。公开源码只保留来源、许可和校验值。准备脚本会生成上面列出的原表与离线启动页，后者将原表逐字节编码，未修改数值。另行分享表格时，请保留来源、许可链接与修改说明，改编的表格沿用相同许可。手动下载后请保留原文件，电子表格软件重新保存可能改变换行并导致校验失败。
