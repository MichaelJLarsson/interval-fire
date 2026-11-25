import { act, renderHook } from '@testing-library/react-native'

import { useWorkoutBuilder } from '../useWorkoutBuilder'

describe('useWorkoutBuilder', () => {
  describe('initial state', () => {
    it('uses defaults when called with no arguments', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder())
      expect(result.current.state.workSecs).toBe(20)
      expect(result.current.state.restSecs).toBe(10)
      expect(result.current.state.rounds).toBe(8)
      expect(result.current.state.prepSecs).toBe(10)
      expect(result.current.state.warmupSecs).toBe(0)
      expect(result.current.state.cooldownSecs).toBe(0)
    })

    it('merges provided initial values over defaults', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ workSecs: 45, rounds: 10 }))
      expect(result.current.state.workSecs).toBe(45)
      expect(result.current.state.rounds).toBe(10)
      expect(result.current.state.restSecs).toBe(10) // default
    })
  })

  describe('set', () => {
    it('directly sets any field', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder())
      await act(() => result.current.set('name', 'My Workout'))
      expect(result.current.state.name).toBe('My Workout')
    })

    it('can toggle booleans', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder())
      await act(() => result.current.set('audioCues', false))
      expect(result.current.state.audioCues).toBe(false)
    })
  })

  describe('adjustWork', () => {
    it('increments by 5s below 60s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ workSecs: 20 }))
      await act(() => result.current.adjustWork(1))
      expect(result.current.state.workSecs).toBe(25)
    })

    it('increments by 15s at 60s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ workSecs: 60 }))
      await act(() => result.current.adjustWork(1))
      expect(result.current.state.workSecs).toBe(75)
    })

    it('clamps to minimum of 5s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ workSecs: 5 }))
      await act(() => result.current.adjustWork(-1))
      expect(result.current.state.workSecs).toBe(5)
    })
  })

  describe('adjustRest', () => {
    it('decrements by 5s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ restSecs: 10 }))
      await act(() => result.current.adjustRest(-1))
      expect(result.current.state.restSecs).toBe(5)
    })

    it('allows rest to reach 0 (unlike work)', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ restSecs: 5 }))
      await act(() => result.current.adjustRest(-1))
      expect(result.current.state.restSecs).toBe(0)
    })
  })

  describe('adjustRounds', () => {
    it('increments rounds', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ rounds: 8 }))
      await act(() => result.current.adjustRounds(1))
      expect(result.current.state.rounds).toBe(9)
    })

    it('decrements rounds', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ rounds: 8 }))
      await act(() => result.current.adjustRounds(-1))
      expect(result.current.state.rounds).toBe(7)
    })

    it('clamps at minimum of 1', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ rounds: 1 }))
      await act(() => result.current.adjustRounds(-1))
      expect(result.current.state.rounds).toBe(1)
    })

    it('clamps at maximum of 30', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ rounds: 30 }))
      await act(() => result.current.adjustRounds(1))
      expect(result.current.state.rounds).toBe(30)
    })
  })

  describe('adjustWarmup', () => {
    it('increments by 30s below 120s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ warmupSecs: 0 }))
      await act(() => result.current.adjustWarmup(1))
      expect(result.current.state.warmupSecs).toBe(30)
    })

    it('increments by 60s at 120s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ warmupSecs: 120 }))
      await act(() => result.current.adjustWarmup(1))
      expect(result.current.state.warmupSecs).toBe(180)
    })

    it('clamps at 0', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ warmupSecs: 0 }))
      await act(() => result.current.adjustWarmup(-1))
      expect(result.current.state.warmupSecs).toBe(0)
    })
  })

  describe('adjustCooldown', () => {
    it('increments by 30s below 120s', async () => {
      const { result } = await renderHook(() => useWorkoutBuilder({ cooldownSecs: 90 }))
      await act(() => result.current.adjustCooldown(1))
      expect(result.current.state.cooldownSecs).toBe(120)
    })
  })

  describe('computed values', () => {
    it('totalSecs includes warmup, cooldown, and intervals', async () => {
      const { result } = await renderHook(() =>
        useWorkoutBuilder({
          workSecs: 20,
          restSecs: 10,
          rounds: 8,
          warmupSecs: 60,
          cooldownSecs: 60,
        }),
      )
      // 8 * (20 + 10) + 60 + 60 = 240 + 120 = 360
      expect(result.current.totalSecs).toBe(360)
    })

    it('intervalSecs excludes warmup and cooldown', async () => {
      const { result } = await renderHook(() =>
        useWorkoutBuilder({
          workSecs: 20,
          restSecs: 10,
          rounds: 8,
          warmupSecs: 60,
          cooldownSecs: 60,
        }),
      )
      expect(result.current.intervalSecs).toBe(240)
    })

    it('totalSecs updates reactively when state changes', async () => {
      const { result } = await renderHook(() =>
        useWorkoutBuilder({ workSecs: 20, restSecs: 10, rounds: 8 }),
      )
      expect(result.current.totalSecs).toBe(240)
      await act(() => result.current.adjustRounds(1))
      expect(result.current.totalSecs).toBe(270) // 9 * 30
    })
  })
})
