// @vitest-environment jsdom
import { it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import App from '../../src/app/App'
import { createServices } from '../../src/app/services'
import { SNAPSHOT_KEY } from '../../src/adapters/storage'
import { libraryReturn } from '../fixtures/scenario'

afterEach(() => {
  cleanup()
  localStorage.clear()
  window.location.hash = ''
})
it('L05 首次保存可见区间失败时可以重试', () => {
  const services = createServices()
  vi.spyOn(services.store, 'save').mockImplementationOnce(() => {
    throw Error('Storage unavailable')
  })
  window.location.hash = '#/study'
  render(<App services={services} />)
  expect(screen.getByRole('alert').textContent).toContain('仅本次有效')
  fireEvent.click(screen.getByText('重试保存'))
  expect(services.store.load()?.studyViews).toHaveLength(1)
  expect(screen.queryByRole('alert')).toBeNull()
})
it('T08 写入失败保留页面并允许重试', () => {
  const services = createServices()
  window.location.hash = '#/study'
  render(<App services={services} />)
  const save = vi.spyOn(services.store, 'save').mockImplementationOnce(() => {
    throw Error('Storage unavailable')
  })
  fireEvent.click(screen.getByRole('button', { name: '开始学习' }))
  expect(screen.getByRole('alert').textContent).toContain('仅本次有效')
  fireEvent.click(screen.getByText('重试保存'))
  expect(save).toHaveBeenCalledTimes(2)
  expect(services.store.load()?.studies).toHaveLength(1)
})
it('损坏的快照不能被默认值覆盖', () => {
  localStorage.setItem(SNAPSHOT_KEY, '{"schemaVersion":99}')
  window.location.hash = '#/study'
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '开始学习' }))
  expect(screen.getByRole('alert').textContent).toContain('原记录无法读取')
  expect(localStorage.getItem(SNAPSHOT_KEY)).toBe('{"schemaVersion":99}')
})
it('用固定时钟与虚构快照打开学习页', () => {
  const ctx = libraryReturn()
  const services = createServices()
  services.clock = ctx.clock
  services.store.save(ctx.state)
  window.location.hash = '#/study/s-1'
  render(<App services={services} />)
  fireEvent.click(screen.getByText('起身走了走'))
  fireEvent.change(screen.getByLabelText('实际步行分钟数'), { target: { value: '3' } })
  fireEvent.click(screen.getByText('补时长'))
  expect(screen.getByRole('timer').textContent).toBe('00:49:00')
  fireEvent.click(screen.getByText('撤销间歇'))
  expect(screen.getByRole('timer').textContent).toBe('00:52:00')
})
