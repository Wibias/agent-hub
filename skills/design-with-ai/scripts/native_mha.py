from torch import nn
from torch.nn.functional import scaled_dot_product_attention

class MHA(nn.Module):
    """Inference-only SDPA adapter for UniRig ResidualCrossAttn."""
    def __init__(self, embed_dim, num_heads, cross_attn):
        super().__init__()
        assert cross_attn and embed_dim % num_heads == 0
        self.Wq = nn.Linear(embed_dim, embed_dim)
        self.Wkv = nn.Linear(embed_dim, 2 * embed_dim)
        self.out_proj = nn.Linear(embed_dim, embed_dim)
        self.heads = num_heads

    def forward(self, x, x_kv):
        b, n, c = x.shape
        q = self.Wq(x).reshape(b, n, self.heads, c // self.heads)
        k, v = self.Wkv(x_kv).reshape(b, -1, 2, self.heads, c // self.heads).unbind(2)
        y = scaled_dot_product_attention(q.transpose(1,2), k.transpose(1,2), v.transpose(1,2))
        return self.out_proj(y.transpose(1,2).reshape(b,n,c))
