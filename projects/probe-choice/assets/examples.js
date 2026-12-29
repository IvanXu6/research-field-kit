globalThis.PROBE_SAMPLES={
  "boxes": {
    "title": "四只巡展箱",
    "question": "箱签被雨打湿了。先看什么，能把物料送对地方？",
    "unit": "秒",
    "probes": [
      {
        "id": "size",
        "label": "量箱长",
        "cost": 5,
        "columns": [
          "长度 / cm"
        ]
      },
      {
        "id": "mass",
        "label": "整箱称重",
        "cost": 20,
        "columns": [
          "重量 / kg"
        ]
      },
      {
        "id": "ribs",
        "label": "翻看底座",
        "cost": 30,
        "columns": [
          "加强筋根数"
        ]
      },
      {
        "id": "scan",
        "label": "拆包装核对",
        "cost": 80,
        "columns": [
          "装箱单号"
        ]
      }
    ],
    "cases": [
      {
        "id": "灯具",
        "actions": [
          "送灯光台"
        ],
        "readings": {
          "size": [
            [
              57,
              62
            ]
          ],
          "mass": [
            [
              11,
              13
            ]
          ],
          "ribs": [
            [
              1,
              2
            ]
          ],
          "scan": [
            [
              1601,
              1601
            ]
          ]
        }
      },
      {
        "id": "音箱",
        "actions": [
          "送音控台"
        ],
        "readings": {
          "size": [
            [
              58,
              63
            ]
          ],
          "mass": [
            [
              18,
              20
            ]
          ],
          "ribs": [
            [
              1,
              2
            ]
          ],
          "scan": [
            [
              1602,
              1602
            ]
          ]
        }
      },
      {
        "id": "幕布",
        "actions": [
          "送主舞台"
        ],
        "readings": {
          "size": [
            [
              92,
              97
            ]
          ],
          "mass": [
            [
              12,
              19
            ]
          ],
          "ribs": [
            [
              1,
              1
            ]
          ],
          "scan": [
            [
              1603,
              1603
            ]
          ]
        }
      },
      {
        "id": "支架",
        "actions": [
          "送侧台"
        ],
        "readings": {
          "size": [
            [
              93,
              98
            ]
          ],
          "mass": [
            [
              12,
              19
            ]
          ],
          "ribs": [
            [
              2,
              2
            ]
          ],
          "scan": [
            [
              1604,
              1604
            ]
          ]
        }
      }
    ]
  },
  "routing": {
    "title": "三场报告的备用房间",
    "question": "只收到一条提醒。现在能直接改订一个共同可用的房间吗？",
    "unit": "分钟",
    "probes": [
      {
        "id": "attend",
        "label": "问到场人数",
        "cost": 1,
        "columns": [
          "人数"
        ]
      },
      {
        "id": "board",
        "label": "核对会务单",
        "cost": 4,
        "columns": [
          "会务单号"
        ]
      }
    ],
    "cases": [
      {
        "id": "小组研讨",
        "actions": [
          "松厅",
          "竹厅"
        ],
        "readings": {
          "attend": [
            [
              6,
              10
            ]
          ],
          "board": [
            [
              81,
              81
            ]
          ]
        }
      },
      {
        "id": "工作坊",
        "actions": [
          "竹厅",
          "梅厅"
        ],
        "readings": {
          "attend": [
            [
              8,
              12
            ]
          ],
          "board": [
            [
              82,
              82
            ]
          ]
        }
      },
      {
        "id": "读书会",
        "actions": [
          "松厅",
          "梅厅"
        ],
        "readings": {
          "attend": [
            [
              10,
              16
            ]
          ],
          "board": [
            [
              83,
              83
            ]
          ]
        }
      }
    ]
  },
  "agent": {
    "title": "修复报表导出",
    "question": "导出结果少了一行。自动助手先向用户索取哪一项证据？",
    "unit": "步",
    "probes": [
      {
        "id": "rows",
        "label": "核对请求载荷",
        "cost": 1,
        "columns": [
          "选中行数",
          "请求行数"
        ]
      },
      {
        "id": "ids",
        "label": "对照行号",
        "cost": 2,
        "columns": [
          "缺少的稳定 ID 数"
        ]
      },
      {
        "id": "pages",
        "label": "对照分页日志",
        "cost": 3,
        "columns": [
          "请求页数"
        ]
      }
    ],
    "cases": [
      {
        "id": "界面取消选择",
        "actions": [
          "确认筛选范围"
        ],
        "readings": {
          "rows": [
            [
              3,
              3
            ],
            [
              3,
              3
            ]
          ],
          "ids": [
            [
              0,
              0
            ]
          ],
          "pages": [
            [
              1,
              1
            ]
          ]
        }
      },
      {
        "id": "换页漏传",
        "actions": [
          "修复跨页选择"
        ],
        "readings": {
          "rows": [
            [
              4,
              4
            ],
            [
              3,
              3
            ]
          ],
          "ids": [
            [
              1,
              1
            ]
          ],
          "pages": [
            [
              1,
              1
            ]
          ]
        }
      },
      {
        "id": "序号错位",
        "actions": [
          "改用稳定 ID"
        ],
        "readings": {
          "rows": [
            [
              4,
              4
            ],
            [
              4,
              4
            ]
          ],
          "ids": [
            [
              1,
              1
            ]
          ],
          "pages": [
            [
              1,
              1
            ]
          ]
        }
      },
      {
        "id": "文件去重",
        "actions": [
          "检查导出键"
        ],
        "readings": {
          "rows": [
            [
              4,
              4
            ],
            [
              4,
              4
            ]
          ],
          "ids": [
            [
              0,
              0
            ]
          ],
          "pages": [
            [
              1,
              1
            ]
          ]
        }
      }
    ]
  },
  "blind": {
    "title": "外观相同的借用箱",
    "question": "只有尺子和秤，能确认应该交还给谁吗？",
    "unit": "秒",
    "probes": [
      {
        "id": "size",
        "label": "量箱长",
        "cost": 6,
        "columns": [
          "长度 / cm"
        ]
      },
      {
        "id": "mass",
        "label": "整箱称重",
        "cost": 8,
        "columns": [
          "重量 / kg"
        ]
      }
    ],
    "cases": [
      {
        "id": "甲队",
        "actions": [
          "还给甲队"
        ],
        "readings": {
          "size": [
            [
              50,
              54
            ]
          ],
          "mass": [
            [
              9,
              10
            ]
          ]
        }
      },
      {
        "id": "乙队",
        "actions": [
          "还给乙队"
        ],
        "readings": {
          "size": [
            [
              53,
              57
            ]
          ],
          "mass": [
            [
              10,
              11
            ]
          ]
        }
      }
    ]
  }
};
