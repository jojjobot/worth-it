// Keeps track of the one render that is running, so the page can show a progress bar.
import { randomUUID } from 'node:crypto'

const jobs = new Map()

export function createJob() {
  const id = randomUUID()
  jobs.set(id, { id, status: 'working', percent: 0, file: null, message: null })
  return id
}

export function getJob(id) {
  return jobs.get(id) ?? null
}

export function updateJob(id, patch) {
  const job = jobs.get(id)
  if (job) Object.assign(job, patch)
}

export function setCancel(id, cancel) {
  const job = jobs.get(id)
  if (job) job.cancel = cancel
}

// Old finished jobs are no use to anyone; keep the list short.
export function forgetOldJobs() {
  const done = [...jobs.values()].filter((j) => j.status !== 'working')
  while (done.length > 5) jobs.delete(done.shift().id)
}
