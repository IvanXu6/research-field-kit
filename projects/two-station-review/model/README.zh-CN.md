# 可选的 Windows CPU 步骤

[English](README.md) · [基础工具](../README.zh-CN.md)

需要把两份本地 GWOSC 文件按时刻对齐，或想看模型如何给 96 秒记录打分时，再用这条路径。普通网页和 Node.js 无需 Python。以下命令从 **two-station-review** 目录运行，需要 64 位 Windows、**CPython 3.12** 和 pip。准备新目录与新文件名，下载前先核对来源。

## 单独安装依赖

```powershell
python -B -m pip --isolated --disable-pip-version-check install --no-deps --no-compile --no-cache-dir --only-binary=:all: --require-hashes --target ../pair-deps -r model/requirements-windows.txt
python -B -S tests/pair_test.py ../pair-deps
```

[清单](requirements-windows.txt)固定了 23 个轮包及其校验值，包括 CPU 版 PyTorch 2.9.1、ML4GW 0.9.0 和 ml4gw-buoy 0.6.1，覆盖这里用到的预处理模块。运行时显式指定依赖目录，与全局安装分开。测试会生成虚构 HDF5，检查时间对齐和无效采集标记。

## 复算一个分数

```powershell
python -B -S model/weights.py fetch ../aframe.pt
python -B -S model/weights.py check ../aframe.pt
node bin/review.cjs sample --seconds 96 --out long.csv
python -B -S model/aframe.py long.csv --deps ../pair-deps --weights ../aframe.pt --out record.json
node bin/review.cjs scan record.json --out review.json
```

只有 pip 和 `fetch` 需要联网。权重单独取自 [ML4GW/Aframe](https://huggingface.co/ML4GW/aframe/tree/2bd04c8e5cce1fa6d6dbfadee457bd24e684a7a3)。加载前检查文件大小 29,132,848 字节及 SHA-256 `ee1d1b47d622b008ec4fce39476239876af175fbfe3c3526819ad976b9699d3e`。只运行可信依赖和指定权重。下载内容沿用上游许可。本项目不分发权重或真实观测。

自制样本包含噪声、升频波和单台突发。显示区间中最高的连续 193 窗均分约为 **8.13，位于 16.3125 秒**。约 16.383 秒的单窗分数为 8.49。两者统计范围不同，都无法判定物理来源。网页平移时只重算相关系数，模型的 11 次时移试验由 Python 预先算好。

在[本机网页](../index.html)打开 **record.json**。它含最后 32 秒的 float32 波形，请妥善保管。**review.json** 只含摘要。模型输入为 `H1,L1`，2048 Hz、196,608 对样本。前 64 秒用来估计噪声，网页起点顺延 64 秒。

## 读取本地 HDF5 文件

```powershell
python -B -S model/pair.py H1.hdf5 L1.hdf5 --gps 101 --seconds 32 --deps ../pair-deps --out pair32.csv
```

把示例起点 101 换成两份文件共同覆盖的整数 GPS 秒。复查时使用程序打印的 `rate`。32 秒模式保留原采样率。96 秒模式输出 2048 Hz，降采样时两端各需多一秒。请核对质量和注入标记。使用 GWOSC 资料时遵循[机构署名要求](https://gwosc.org/acknowledgement/)。
