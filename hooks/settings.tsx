import type { On } from 'claude-code'

import {
  chooseLook, MOVE_RANGE, placePair, settings, showStage, SIZE_RANGE, switchDeco, switchRipple, switchVoice,
} from './actions.js'
import { decor } from './decor.js'

// The settings pane (/ojou): a button for every choice /ojou takes, so nothing needs remembering.

export const SETTINGS_PANE = 'ojou-settings'
export const SETTINGS_TITLE = '下午茶设置'

const STEP = 5
const LABEL_WIDTH = 12

export function registerSettings(on: On): void {
  on('ui.render', { component: 'Pane', requestId: SETTINGS_PANE }, ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)

    // A press does the work, says what it did and redraws everything that shows a choice.
    const act = (work: () => Promise<string>) => async () => {
      $.ui.toast(await work())
      $.ui.invalidate('ui.render')
    }

    const row = (label: string, ...controls: JSX.Element[]) => (
      <Box flexDirection="row" alignItems="center" gap="sm">
        <Box width={LABEL_WIDTH}>
          <Text>{label}</Text>
        </Box>
        {controls}
      </Box>
    )

    const choice = (key: string, label: string, isPicked: boolean, work: () => Promise<string>) => (
      <Button key={key} label={label} variant={isPicked ? 'primary' : 'secondary'} onPress={act(work)} />
    )

    const toggle = (key: string, label: string, isOn: boolean, set: (isOn: boolean) => Promise<string>) =>
      row(label, choice(`${key}-on`, '开', isOn, () => set(true)), choice(`${key}-off`, '关', !isOn, () => set(false)))

    const stepper = (key: 'move' | 'size', label: string, shown: string, range: readonly [number, number]) =>
      row(
        label,
        <Button key={`${key}-down`} label={key === 'move' ? '◀' : '－'} onPress={act(() => placePair($, key, Math.max(range[0], settings[key] - STEP)))} />,
        <Text>{shown}</Text>,
        <Button key={`${key}-up`} label={key === 'move' ? '▶' : '＋'} onPress={act(() => placePair($, key, Math.min(range[1], settings[key] + STEP)))} />,
      )

    const isLive = settings.look === 'live'

    return (
      <Box flexDirection="column" gap="sm" padding="sm">
        {row('皮肤', choice('look-live', '海边', isLive, () => chooseLook($, 'live')), choice('look-off', '关闭', !isLive, () => chooseLook($, 'off')))}
        {toggle('ripple', '海面涟漪', settings.ripple, isOn => switchRipple($, isOn))}
        {stepper('move', '两人的位置', `左起 ${settings.move}%`, MOVE_RANGE)}
        {stepper('size', '两人的大小', `高 ${settings.size}%`, SIZE_RANGE)}
        {toggle('pane', '侧边小舞台', settings.pane, isOn => showStage($, isOn))}
        {toggle('deco', '聊天装饰', decor.isOn, isOn => switchDeco($, isOn))}
        {toggle('voice', '角色口吻', settings.voice, isOn => switchVoice($, isOn))}
        <Text size="footnote" dimColor>
          这些也能用命令改，/ojou help 列出全部。涟漪只在窗口边上露出的海面上起，点一下起水花。
        </Text>
      </Box>
    )
  })
}
