"""Run the pinned multilingual encoder in short batches, CPU only."""

from launch import ROOT as BASE, assets
import numpy as np


def session(model):
    import onnxruntime as ort

    opt = ort.SessionOptions()
    opt.intra_op_num_threads = 3
    opt.inter_op_num_threads = 1
    opt.add_session_config_entry("session.intra_op.allow_spinning", "0")
    opt.add_session_config_entry("session.inter_op.allow_spinning", "0")
    opt.enable_cpu_mem_arena = False
    opt.log_severity_level = 3
    return ort.InferenceSession(
        str(BASE / "assets" / model), opt, providers=["CPUExecutionProvider"]
    )


class Granite:
    """IBM's 97M R2 ONNX model; CLS, no task prefix, L2 normalisation."""

    def __init__(self):
        assets()
        from tokenizers import Tokenizer

        self.tok = Tokenizer.from_file(str(BASE / "assets/granite/tokenizer.json"))
        self.tok.enable_truncation(max_length=512)
        self.tok.enable_padding(
            pad_id=self.tok.token_to_id("<|endoftext|>"), pad_token="<|endoftext|>"
        )
        self.net = session("granite/onnx/model_quint8_avx2.onnx")

    def embed(self, strings):
        if not strings:
            return np.empty((0, 384), np.float32)
        idx = sorted(range(len(strings)), key=lambda j: len(strings[j]))
        output = np.zeros((len(idx), 384), np.float32)
        for i in range(0, len(idx), 6):
            loc = idx[i : i + 6]
            data = self.tok.encode_batch([str(strings[j]) for j in loc])
            ids = np.array([x.ids for x in data], dtype=np.int64)
            mask = np.array([x.attention_mask for x in data], dtype=np.int64)
            hidden = self.net.run(None, {"input_ids": ids, "attention_mask": mask})[0][:, 0, :]
            output[loc] = hidden / np.maximum(1e-8, np.linalg.norm(hidden, axis=-1, keepdims=True))
        if not np.isfinite(output).all():
            raise RuntimeError("无法计算语义向量。")
        return output
