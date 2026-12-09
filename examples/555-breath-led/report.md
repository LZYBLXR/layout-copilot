# 设计读数报告：555呼吸灯板

> 由 layout-copilot 读取生成（工程：`E:\单片机\嘉立创\555呼吸灯板\555呼吸灯板.eprj3`），采集时间 2026-12-09T03:10:37.676Z。本报告只陈述从工程中读到的**事实**；规则判定见 W2 起的"检查项"一节。

## 一、概览

| 项 | 值 |
| --- | --- |
| 工程 | 555呼吸灯板 |
| 板 | Board1 |
| 原理图 | Schematic1 / P3（1 页） |
| PCB | PCB1 |
| 器件数 | 31 |
| 网络数 / 引脚数 | 24 / 98 |
| 板框 | 1575 × 1181 mil |
| 走线 / 过孔 / 飞线 | 404 / 48 / 0 |

## 二、原理图器件

| 位号 | 型号/值 | 封装 | 说明 |
| --- | --- | --- | --- |
| U1 | TLC555 | SOIC-8_L4.9-W3.9-P1.27-LS6.0-BL | TLC555 2.1MHz、250μA、低功耗计时器 |
| R1 | 33k | R0603 | 电阻类型:厚膜电阻;阻值:33kΩ;精度:±1%;功率:100mW;最大工作电压 |
| R2 | 1M | R0603 |  |
| C1 | 1uF | CAP-SMD_L3.2-W1.6-RD | 容值:1uF;精度:±20%;额定电压:16V;等效串联电阻(ESR):10Ω@ |
| C2 | 100nF | C0603 |  |
| R3 | 33k | R0603 | 电阻类型:厚膜电阻;阻值:33kΩ;精度:±1%;功率:100mW;最大工作电压 |
| R7 | 33k | R0603 | 电阻类型:厚膜电阻;阻值:33kΩ;精度:±1%;功率:100mW;最大工作电压 |
| R8 | 27k | R0603 | 电阻类型:厚膜电阻;阻值:27kΩ;精度:±1%;功率:100mW;工作电压:7 |
| C3 | 10uF | CAP-SMD_BD4.0-L4.3-W4.3-LS5.3-FD |  |
| U2 | TLC555 | SOIC-8_L4.9-W3.9-P1.27-LS6.0-BL | TLC555 2.1MHz、250μA、低功耗计时器 |
| R4 | 33k | R0603 | 电阻类型:厚膜电阻;阻值:33kΩ;精度:±1%;功率:100mW;最大工作电压 |
| R5 | 33k | R0603 | 电阻类型:厚膜电阻;阻值:33kΩ;精度:±1%;功率:100mW;最大工作电压 |
| C4 | 100nF | C0603 |  |
| R6 | 220R | R0603 | 电阻类型:厚膜电阻;阻值:220Ω;精度:±5%;功率:100mW;最大工作电压 |
| D1 | RED | LED0603-R-RD_RED |  |
| J1 | USB-C-16P | USB-C-SMD_TYPEC-C16P |  |
| R9 | 5.1k | R0603 | 电阻类型:厚膜电阻;阻值:5.1kΩ;精度:±1%;功率:100mW;工作电压: |
| R10 | 5.1k | R0603 | 电阻类型:厚膜电阻;阻值:5.1kΩ;精度:±1%;功率:100mW;工作电压: |
| U3 | TP4056 | ESOP-8_L4.9-W3.9-P1.27-LS6.0-BL-EP |  |
| C5 | 10uF | CAP-SMD_BD4.0-L4.3-W4.3-LS5.3-FD |  |
| R11 | 1.2k | R0603 | 电阻类型:厚膜电阻;阻值:1.2kΩ;精度:±1%;功率:100mW;工作电压: |
| C6 | 10uF | CAP-SMD_BD4.0-L4.3-W4.3-LS5.3-FD |  |
| R12 | 1k | R0603 |  |
| R13 | 1k | R0603 |  |
| D2 | RED | LED0603-R-RD_RED |  |
| D3 | RED | LED0603-R-RD_RED |  |
| J2 | PH2.0-2P | CONN-TH_2P-P2.00_BOSSIE_BX-PH2.0-2PZZ |  |
| U4 | DW01 | SOT-23-6_L2.9-W1.6-P0.95-LS2.8-BL | 工作电压:1.5V~10V;最大充电电流:-;电池类型:锂电池;电池节数:1; |
| Q1 | 8205 | SOT-23-6_L2.9-W1.6-P0.95-LS2.8-BL |  |
| R14 | 100R | R0603 |  |
| C7 | 100nF | C0603 |  |

## 三、网络（按引脚数降序）

| 网络 | 引脚数 | 引脚 |
| --- | --- | --- |
| GND | 23 | U1-1 TLC555QDRG4-GND Passive, C1-2 CA45-A-16V-1uF-M-2 Input, C2-2 100nF/0603/50V-2 Passive, R8-2 CR0603-FX-2702ELF-2 Passive, C3-2 CAP-SMD 4*5 10uF ±10% 16V-2 Passive, U2-1 TLC555QDRG4-GND Passive, C4-2 100nF/0603/50V-2 Passive, D1-2 HX_R_002(RED)-C Input, J1-A1 Type-C 16-GND Passive, J1-A12 Type-C 16-GND Passive, J1-B1 Type-C 16-GND Passive, J1-B12 Type-C 16-GND Passive, J1-0 Type-C 16-SHELL Passive, R9-2 RMC06035.1K1%N-2 Passive, R10-2 RMC06035.1K1%N-2 Passive, U3-9 TP4056-EP Passive, U3-3 TP4056-GND Passive, U3-1 TP4056-TEMP Passive, C5-2 CAP-SMD 4*5 10uF ±10% 16V-2 Passive, R11-2 CR0603FA1201G-2 Input, C6-2 CAP-SMD 4*5 10uF ±10% 16V-2 Passive, U4-2 DW01-CSI Passive, Q1-1 8205-S1 Passive |
| VBAT | 11 | U1-4 TLC555QDRG4-RESET Passive, U1-8 TLC555QDRG4-VDD Passive, R1-1 MCR03ERTF3302-1 Passive, R7-1 MCR03ERTF3302-1 Passive, U2-4 TLC555QDRG4-RESET Passive, U2-8 TLC555QDRG4-VDD Passive, R4-1 MCR03ERTF3302-1 Passive, U3-5 TP4056-BAT Passive, C6-1 CAP-SMD 4*5 10uF ±10% 16V-1 Passive, J2-1 PH2.0-2P-1 Passive, R14-1 100k-1 Passive |
| VBUS | 9 | J1-A4 Type-C 16-VBUS Passive, J1-A9 Type-C 16-VBUS Passive, J1-B4 Type-C 16-VBUS Passive, J1-B9 Type-C 16-VBUS Passive, U3-8 TP4056-CE Passive, U3-4 TP4056-VCC Passive, C5-1 CAP-SMD 4*5 10uF ±10% 16V-1 Passive, R12-1 1k-1 Passive, R13-1 1k-1 Passive |
| CELLN | 5 | J2-2 PH2.0-2P-2 Passive, U4-4 DW01-TD Passive, U4-6 DW01-VSS Passive, Q1-3 8205-S2 Passive, C7-2 100nF/0603/50V-2 Passive |
| N_CV | 5 | R3-2 MCR03ERTF3302-2 Passive, R7-2 MCR03ERTF3302-2 Passive, R8-1 CR0603-FX-2702ELF-1 Passive, C3-1 CAP-SMD 4*5 10uF ±10% 16V-1 Passive, U2-5 TLC555QDRG4-CONT Passive |
| N_OSC1 | 4 | U1-2 TLC555QDRG4-TRIG Passive, U1-6 TLC555QDRG4-THRES Passive, R2-2 1M-2 Passive, C1-1 CA45-A-16V-1uF-M-1 Input |
| N_OSC2 | 4 | U2-2 TLC555QDRG4-TRIG Passive, U2-6 TLC555QDRG4-THRES Passive, R5-2 MCR03ERTF3302-2 Passive, C4-1 100nF/0603/50V-1 Passive |
| N_DIS1 | 3 | U1-7 TLC555QDRG4-DISCH Passive, R1-2 MCR03ERTF3302-2 Passive, R2-1 1M-1 Passive |
| N_DIS2 | 3 | U2-7 TLC555QDRG4-DISCH Passive, R4-2 MCR03ERTF3302-2 Passive, R5-1 MCR03ERTF3302-1 Passive |
| N_DWVDD | 3 | U4-5 DW01-VDD Passive, R14-2 100k-2 Passive, C7-1 100nF/0603/50V-1 Passive |
| N_CC1 | 2 | J1-A5 Type-C 16-CC1 Passive, R9-1 RMC06035.1K1%N-1 Passive |
| N_CC2 | 2 | J1-B5 Type-C 16-CC2 Passive, R10-1 RMC06035.1K1%N-1 Passive |
| N_CHRG | 2 | U3-7 TP4056-CHRG Passive, D2-2 HX_R_002(RED)-C Input |
| N_CONT1 | 2 | U1-5 TLC555QDRG4-CONT Passive, C2-1 100nF/0603/50V-1 Passive |
| N_DRAIN | 2 | Q1-2 8205-D Passive, Q1-5 8205-D Passive |
| N_LED1A | 2 | R6-2 SCR0603J220R-2 Passive, D1-1 HX_R_002(RED)-A Input |
| N_LED2A | 2 | R12-2 1k-2 Passive, D2-1 HX_R_002(RED)-A Input |
| N_LED3A | 2 | R13-2 1k-2 Passive, D3-1 HX_R_002(RED)-A Input |
| N_OC | 2 | U4-3 DW01-OC Passive, Q1-4 8205-G2 Passive |
| N_OD | 2 | U4-1 DW01-OD Passive, Q1-6 8205-G1 Passive |
| N_PROG | 2 | U3-2 TP4056-PROG Passive, R11-1 CR0603FA1201G-1 Input |
| N_PWM | 2 | U2-3 TLC555QDRG4-OUT Passive, R6-1 SCR0603J220R-1 Passive |
| N_STDBY | 2 | U3-6 TP4056-STDBY Passive, D3-2 HX_R_002(RED)-C Input |
| N_TRI | 2 | U1-3 TLC555QDRG4-OUT Passive, R3-1 MCR03ERTF3302-1 Passive |

## 四、PCB

| 项 | 值 |
| --- | --- |
| 板框尺寸 | 1575 × 1181 mil（40.0 × 30.0 mm） |
| 器件数 | 31 |
| 走线段数 | 404 |
| 层分布 | 层 1：304，层 2：100 |
| 线宽分布 | 10 mil / 0.25 mm：404 段 |
| 过孔 | 48 个，孔径 12 mil，盘径 24 mil |
| 飞线 | 0 |

各网络走线（前 12 个，按段数）

| 网络 | 段数 | 过孔 | 最小线宽 | 最大线宽 |
| --- | --- | --- | --- | --- |
| GND | 83 | 4 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| VBAT | 46 | 4 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| VBUS | 38 | 3 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_CV | 28 | 5 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| CELLN | 26 | 1 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_OSC2 | 16 | 2 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_CHRG | 14 | 2 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_OC | 14 | 2 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_LED1A | 13 | 2 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_DIS2 | 12 | 0 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_DWVDD | 12 | 2 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |
| N_CC2 | 12 | 4 | 10 mil / 0.25 mm | 10 mil / 0.25 mm |

## 五、DRC 现状

| 来源 | 结果 |
| --- | --- |
| 原理图 ATTRMATCHCODE | 1 条 |
| PCB 总体 | failed，1 条 |
| PCB Import Changes | Netlist Error：PCB and schematic netlist does not match. You can click on the rule name "Import Changes" to view the difference. |

> 说明：PCB 侧的 “Import Changes / Netlist Error” 是 PCB 保存的导入时间戳落后于原理图时的提示，不等价于电气连接错误；`get_drc` 会比对两侧网络名集合来区分真假。

## 六、检查项（12 条工程规则）

12 条规则：error 18，warn 0，info 2。

| 规则 | 标题 | 结论 | 读数 |
| --- | --- | --- | --- |
| R01 | 电源网络走线载流 | 通过 | 42 项 |
| R02 | 电源网络换层过孔 | 通过 | 24 项 |
| R03 | 单端过孔载流（孔径/环宽） | 通过 | 1 项 |
| R04 | 去耦电容靠近电源引脚 | 不合规 | 2 项 |
| R05 | 同一网络线宽突变 | 通过 | 24 项 |
| R06 | 信号换层处地过孔回流 | 注意 | 37 项 |
| R07 | 不同网络焊盘间距 | 通过 | 99 项；最近的不同网络焊盘边距 1.02 mm（R14.2 / J1.B5） |
| R08 | 不同网络走线间距 | 不合规 | 404 项 |
| R09 | 器件到板边距离 | 通过 | 105 项 |
| R10 | 单引脚网络（悬空） | 通过 | 24 项 |
| R11 | 对外接口的 ESD/浪涌保护 | 注意 | 2 项 |
| R12 | 丝印压焊盘 | 无法判定 | — |

### 问题明细

**ERROR · R04 U1 的 VBAT 去耦电容太远**

- 事实：最近电容 C6 距引脚 12.1 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U1 的 VBAT 去耦电容太远**

- 事实：最近电容 C6 距引脚 6.5 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U3 的 VBAT 去耦电容太远**

- 事实：最近电容 C6 距引脚 22.2 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U2 的 VBAT 去耦电容太远**

- 事实：最近电容 C6 距引脚 13.6 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U2 的 VBAT 去耦电容太远**

- 事实：最近电容 C6 距引脚 13.4 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U3 的 VBUS 去耦电容太远**

- 事实：最近电容 C5 距引脚 12.3 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R04 U3 的 VBUS 去耦电容太远**

- 事实：最近电容 C5 距引脚 12.8 mm，超过 5 mm。
- 建议：把电容移到引脚 3 mm 内，并让地端过孔直接落到地平面上。

**ERROR · R08 走线间距不足：CELLN ↔ N_OD**

- 事实：边到边 0.18 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_OSC2 ↔ N_DIS2**

- 事实：边到边 0.18 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_DIS2 ↔ VBAT**

- 事实：边到边 0.13 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：VBAT ↔ N_LED3A**

- 事实：边到边 0.16 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：VBAT ↔ N_LED2A**

- 事实：边到边 0.17 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_CHRG ↔ CELLN**

- 事实：边到边 0.18 mm（层 2），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_CHRG ↔ N_CC1**

- 事实：边到边 0.18 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_OD ↔ CELLN**

- 事实：边到边 0.20 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：GND ↔ N_CV**

- 事实：边到边 0.18 mm（层 2），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：N_LED1A ↔ N_CV**

- 事实：边到边 0.11 mm（层 2），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**ERROR · R08 走线间距不足：VBAT ↔ N_DWVDD**

- 事实：边到边 0.14 mm（层 1），工艺下限 0.2 mm。
- 建议：优先移动其中一段走线的通道，或缩窄线宽；不要靠削焊盘解决。

**INFO · R06 27 个信号过孔附近没有地过孔**

- 事实：在这些过孔 5 mm 内找不到 GND 过孔（本板为 2 层，地回流可沿走线绕行，故降级为提示）。
- 建议：在每个信号过孔 1–2 mm 内补一个 GND 过孔（stitching），特别是高速或时钟信号。

**INFO · R11 2 个对外连接器，未见 ESD 保护器件**

- 事实：连接器：J1、J2；原理图中没有 TVS/ESD 二极管。这是"设计取舍"而非错误：实验板可以接受，但对外售卖的产品通常要加。
- 建议：在 VBUS/D+/D− 上加一颗 ESD 阵列（如 USBLC6-2SC6），并让地线就近打过孔。

### 未能判定的规则（如实列出）

- **R12 丝印压焊盘**：客户端 CLI 未暴露丝印原语（4.1.117 上 pcb_PrimitiveString 返回 0 条），本规则无法自动判定；请在 GUI 中"制造 → 检查丝印"或升级到暴露该接口的版本后复跑。

