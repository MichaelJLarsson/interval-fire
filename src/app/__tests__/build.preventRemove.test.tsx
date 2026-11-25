// Regression tests for the Build screen's unsaved-changes guard (`usePreventRemove`).
//
// Expo Router 58 ships its own React Navigation with different prevent-remove semantics, which
// broke this flow twice during the SDK 58 upgrade: importing the hook from @react-navigation/native
// crashed the screen, and re-dispatching the blocked action made the "Save changes?" alert loop.
// These tests drive the real BuildScreen inside a real expo-router Stack.
import React from 'react'
import * as ReactNative from 'react-native'
import { Alert, Text } from 'react-native'
import { router, Stack } from 'expo-router'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

import { STARTER_PRESETS } from '@/constants/presets'
import { usePresetsStore } from '@/store/presetsStore'

// ─── Reanimated stub ─────────────────────────────────────────────────────────────
// expo-router/testing-library registers its own Reanimated mock on import. Under Jest 30 the
// official mock it wraps fails to load, so the module collapses to `{}`. Fill that shared module
// object in place (before BuildScreen is required) with just enough API for the Build screen.
// Animations are irrelevant here: shared values hold their target and Animated.* renders plain views.
// `require` (not `import`) is deliberate: it returns the live module object, and BuildScreen must load
// only after the stub is in place.
/* eslint-disable @typescript-eslint/no-require-imports */
const identity = (value: unknown) => value
const easing = () => identity

Object.assign(require('react-native-reanimated'), {
  __esModule: true,
  default: new Proxy(
    { createAnimatedComponent: (component: unknown) => component },
    {
      get: (target: Record<string | symbol, unknown>, key) =>
        target[key] ?? (ReactNative as Record<string | symbol, unknown>)[key],
    },
  ),
  useSharedValue: function useSharedValue(initial: unknown) {
    const reference = React.useRef({
      value: initial,
      set(next: unknown) {
        this.value = next
      },
    })
    return reference.current
  },
  useAnimatedStyle: () => ({}),
  withTiming: identity,
  withSpring: identity,
  withDelay: (_delay: number, value: unknown) => value,
  withSequence: (...values: unknown[]) => values[values.length - 1],
  interpolateColor: () => 'transparent',
  Easing: {
    in: easing,
    out: easing,
    inOut: easing,
    back: easing,
    ease: identity,
    cubic: identity,
    quad: identity,
    linear: identity,
  },
})
Object.assign(require('react-native-worklets'), {
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
})

const BuildScreen = require('../build').default
/* eslint-enable @typescript-eslint/no-require-imports */

// ─── Harness ─────────────────────────────────────────────────────────────────────

function Layout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="build" options={{ presentation: 'modal' }} />
      <Stack.Screen name="timer" />
    </Stack>
  )
}

const routes = {
  _layout: Layout,
  index: () => <Text>home</Text>,
  timer: () => <Text>timer</Text>,
  build: BuildScreen,
}

type AlertButton = { text: string; onPress?: () => void }

const lastAlertButton = (text: string): AlertButton | undefined => {
  const calls = jest.mocked(Alert.alert).mock.calls
  const buttons = (calls[calls.length - 1]?.[2] ?? []) as AlertButton[]
  return buttons.find((button) => button.text === text)
}

const saveChangesPrompts = () =>
  jest.mocked(Alert.alert).mock.calls.filter(([title]) => title === 'Save changes?').length

async function openBuilder(href: '/build' | `/build?presetId=${string}` = '/build') {
  await renderRouter(routes)
  await act(() => router.push(href))
  expect(screen).toHavePathname('/build')
}

/** Makes an unsaved change by picking a workout type other than the current one. */
async function editWorkout(currentTypeLabel = 'HIIT') {
  await fireEvent.press(screen.getByText(currentTypeLabel === 'Running' ? 'Cardio' : 'Running'))
}

/** The react-native-screens <Screen> hosting the Build screen, for simulating native gestures. */
type HostNode = { props: Record<string, any>; parent: HostNode | null }

function nativeBuildScreen() {
  let node = screen.getByText('Save') as unknown as HostNode | null
  while (node && !node.props.onNativeDismissCancelled) node = node.parent
  if (!node) throw new Error('Could not find the native screen hosting the Build screen')
  return node
}

const navigationProblems: string[] = []

beforeEach(() => {
  usePresetsStore.setState({ presets: STARTER_PRESETS })
  navigationProblems.length = 0
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  // Fail on the class of errors these flows have produced: update loops inside navigation
  // listeners, and hooks that can't find the router's navigator.
  const record = (message: unknown) => {
    const text = String(message)
    if (/Maximum update depth|navigation event listener|navigation object/i.test(text)) {
      navigationProblems.push(text)
    }
  }
  jest.spyOn(console, 'warn').mockImplementation(record)
  jest.spyOn(console, 'error').mockImplementation(record)
})

afterEach(() => {
  jest.restoreAllMocks()
  expect(navigationProblems).toEqual([])
})

// ─── Tests ───────────────────────────────────────────────────────────────────────

describe('Build screen unsaved-changes guard', () => {
  it('closes without prompting when nothing changed', async () => {
    await openBuilder()
    await act(() => router.back())

    expect(Alert.alert).not.toHaveBeenCalled()
    expect(screen).toHavePathname('/')
  })

  it('prompts and stays open when dismissed with unsaved changes', async () => {
    await openBuilder()
    await editWorkout()
    await act(() => router.back())

    expect(saveChangesPrompts()).toBe(1)
    expect(screen).toHavePathname('/build')
  })

  it('prompts when the native swipe-down is cancelled because of unsaved changes', async () => {
    await openBuilder()
    await editWorkout()
    const nativeScreen = nativeBuildScreen()
    expect(nativeScreen.props.preventNativeDismiss).toBe(true)

    await act(() =>
      nativeScreen.props.onNativeDismissCancelled({ nativeEvent: { dismissCount: 1 } }),
    )

    expect(saveChangesPrompts()).toBe(1)
    expect(screen).toHavePathname('/build')
  })

  it('Discard closes the screen without saving', async () => {
    await openBuilder()
    await editWorkout()
    await act(() => router.back())
    await act(() => lastAlertButton('Discard')?.onPress?.())

    expect(screen).toHavePathname('/')
    expect(saveChangesPrompts()).toBe(1)
    expect(usePresetsStore.getState().presets).toHaveLength(STARTER_PRESETS.length)
  })

  it('Save in the prompt saves the workout and closes the screen', async () => {
    await openBuilder()
    await editWorkout()
    await act(() => router.back())
    await act(() => lastAlertButton('Save')?.onPress?.())

    expect(screen).toHavePathname('/')
    expect(saveChangesPrompts()).toBe(1)
    const presets = usePresetsStore.getState().presets
    expect(presets).toHaveLength(STARTER_PRESETS.length + 1)
    expect(presets[0].type).toBe('running')
  })

  it('Cancel keeps the screen open and the guard active', async () => {
    await openBuilder()
    await editWorkout()
    await act(() => router.back())
    // Cancel is a no-op button: the alert simply closes.
    await act(() => router.back())

    expect(saveChangesPrompts()).toBe(2)
    expect(screen).toHavePathname('/build')
  })

  it('the Save button saves and closes without prompting', async () => {
    await openBuilder()
    await editWorkout()
    await fireEvent.press(screen.getByText('Save'))

    expect(saveChangesPrompts()).toBe(0)
    expect(screen).toHavePathname('/')
    expect(usePresetsStore.getState().presets).toHaveLength(STARTER_PRESETS.length + 1)
  })

  it('Start Workout saves and opens the timer without prompting', async () => {
    await openBuilder()
    await editWorkout()
    await fireEvent.press(screen.getByText('Start Workout'))

    expect(saveChangesPrompts()).toBe(0)
    expect(screen).toHavePathname('/timer')
    expect(usePresetsStore.getState().presets).toHaveLength(STARTER_PRESETS.length + 1)
  })

  it('deleting an edited workout closes without prompting to save it back', async () => {
    const preset = STARTER_PRESETS[0]
    await openBuilder(`/build?presetId=${preset.id}`)
    await editWorkout('HIIT')
    await fireEvent.press(screen.getByText('Delete workout'))
    await act(() => lastAlertButton('Delete')?.onPress?.())

    expect(saveChangesPrompts()).toBe(0)
    expect(screen).toHavePathname('/')
    expect(usePresetsStore.getState().presets.some((p) => p.id === preset.id)).toBe(false)
  })
})
