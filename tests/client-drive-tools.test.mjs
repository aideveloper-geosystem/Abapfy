import test from 'node:test'
import assert from 'node:assert/strict'
import { TextEncoder } from 'node:util'
import { File } from 'node:buffer'
import { loadTs } from './load-typescript.mjs'

const fileWorkspace = loadTs('src/renderer/src/lib/fileWorkspace.ts', {}, { TextEncoder })
const recovery = loadTs('src/renderer/src/lib/providerRecovery.ts')

const attachmentMocks = {
  'pdfjs-dist/legacy/build/pdf.mjs': {
    GlobalWorkerOptions: {},
    getDocument: () => ({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getTextContent: async () => ({ items: [{ str: 'PDF EXTRAIDO' }] })
        })
      })
    })
  },
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url': { default: 'worker' },
  mammoth: {
    default: {
      extractRawText: async () => ({ value: 'EF X COMPLETA EXTRAIDA DO DOCX ORIGINAL' })
    }
  }
}
const attachments = loadTs('src/renderer/src/lib/attachments.ts', attachmentMocks)

function driveFixture(options = {}) {
  let user = options.userId ?? 'user-1'
  let allowUpdate = options.allowUpdate ?? true
  let allowUpload = options.allowUpload ?? true
  let folderSeq = 0
  const modules = [
    { id: 'mod-prog', client_id: 'client-1', name: 'Programas', description: 'Fontes ABAP' },
    { id: 'mod-ef', client_id: 'client-1', name: 'EFs', description: 'Especificações Funcionais' },
    { id: 'mod-dtec', client_id: 'client-1', name: 'DTECs', description: 'Documentação Técnica' },
    { id: 'mod-other', client_id: 'client-2', name: 'Programas', description: 'Outro cliente' }
  ]
  const folders = [
    { id: 'fld-sd', client_id: 'client-1', module_id: 'mod-ef', parent_id: null, name: 'SD' },
    { id: 'fld-sd-faturamento', client_id: 'client-1', module_id: 'mod-ef', parent_id: 'fld-sd', name: 'Faturamento' },
    { id: 'fld-zprog', client_id: 'client-1', module_id: 'mod-prog', parent_id: null, name: 'Relatorios' }
  ]
  const files = [
    {
      id: 'file-ef-x',
      client_id: 'client-1',
      module_id: 'mod-ef',
      folder_id: 'fld-sd-faturamento',
      name: 'EF_X_Faturamento.docx',
      content: 'prefixo antigo\n\n[...conteúdo truncado — arquivo maior que 60000 caracteres...]',
      mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size_bytes: 4096,
      storage_path: 'client-1/mod-ef/file-ef-x/original.docx',
      deleted_at: null,
      updated_at: '2026-10-01T10:00:00Z',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'file-ef-default',
      client_id: 'client-1',
      module_id: 'mod-ef',
      folder_id: null,
      name: 'default.docx',
      content: 'MODELO PADRAO EF',
      mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size_bytes: 2048,
      storage_path: 'client-1/mod-ef/file-ef-default/original.docx',
      deleted_at: null,
      updated_at: '2026-10-01T10:00:00Z',
      created_at: '2026-10-01T10:00:00Z'
    },
    {
      id: 'file-prog-1',
      client_id: 'client-1',
      module_id: 'mod-prog',
      folder_id: 'fld-zprog',
      name: 'ZSD_FATURAMENTO.abap',
      content: 'REPORT zsd_faturamento.\nSELECT vbeln FROM vbrk INTO TABLE @DATA(lt_vbrk).\n',
      mime_type: 'text/plain',
      size_bytes: 78,
      storage_path: 'client-1/mod-prog/file-prog-1/original.abap',
      deleted_at: null,
      updated_at: '2026-10-02T10:00:00Z',
      created_at: '2026-10-02T10:00:00Z'
    },
    {
      id: 'file-root-notes',
      client_id: 'client-1',
      module_id: 'mod-prog',
      folder_id: null,
      name: 'README.md',
      content: '# Programas\nIndice inicial do cliente.',
      mime_type: 'text/markdown',
      size_bytes: 39,
      storage_path: 'client-1/mod-prog/file-root-notes/original.md',
      deleted_at: null,
      updated_at: '2026-10-02T11:00:00Z',
      created_at: '2026-10-02T11:00:00Z'
    },
    {
      id: 'file-foreign',
      client_id: 'client-2',
      module_id: 'mod-other',
      folder_id: null,
      name: 'SEGREDO_OUTRO_CLIENTE.md',
      content: 'NAO PODE SER LIDO',
      mime_type: 'text/markdown',
      size_bytes: 17,
      storage_path: 'client-2/mod-other/file-foreign/original.md',
      deleted_at: null,
      updated_at: '2026-10-02T11:00:00Z',
      created_at: '2026-10-02T11:00:00Z'
    },
    {
      id: 'file-trashed',
      client_id: 'client-1',
      module_id: 'mod-prog',
      folder_id: null,
      name: 'EXCLUIDO.abap',
      content: 'REPORT z_old.',
      mime_type: 'text/plain',
      size_bytes: 13,
      storage_path: 'client-1/mod-prog/file-trashed/original.abap',
      deleted_at: '2026-10-03T00:00:00Z',
      updated_at: '2026-10-03T00:00:00Z',
      created_at: '2026-10-01T00:00:00Z'
    }
  ]

  const storageBlobs = new Map([
    ['client-1/mod-ef/file-ef-x/original.docx', new Blob(['fake-docx-bytes'])],
    ['client-1/mod-prog/file-root-notes/original.md', new Blob(['# Programas\nIndice inicial do cliente.'])]
  ])
  const storageUploads = []
  const storageUpdates = []

  const tableRows = (table) => {
    if (table === 'client_modules') return modules
    if (table === 'client_folders') return folders
    if (table === 'client_files') return files
    throw new Error(`Unexpected table: ${table}`)
  }

  const supabase = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: user } } }, error: null })
    },
    rpc: async (name) => {
      if (name === 'can_upload_client_file_path') {
        return { data: allowUpload, error: null }
      }
      return { data: null, error: { message: `Unknown rpc ${name}` } }
    },
    storage: {
      from: () => ({
        download: async (path) => {
          const blob = storageBlobs.get(path)
          return blob ? { data: blob, error: null } : { data: null, error: { message: 'Not found' } }
        },
        upload: async (path, blob) => {
          if (storageBlobs.has(path)) return { error: { message: 'Already exists' } }
          storageBlobs.set(path, blob)
          storageUploads.push({ path, size: blob.size })
          return { error: null }
        },
        update: async (path, blob) => {
          storageBlobs.set(path, blob)
          storageUpdates.push({ path, size: blob.size })
          return { error: null }
        },
        remove: async (paths) => {
          for (const p of paths) storageBlobs.delete(p)
          return { error: null }
        }
      })
    },
    from(table) {
      const req = {
        table,
        filters: [],
        range: [0, Infinity],
        insertPayload: null,
        updatePayload: null
      }
      const applyFilters = () => tableRows(table).filter((row) => req.filters.every((fn) => fn(row)))
      const q = {
        select() {
          return q
        },
        eq(key, value) {
          req.filters.push((row) => row[key] === value)
          return q
        },
        is(key, value) {
          req.filters.push((row) => row[key] === value)
          return q
        },
        in(key, values) {
          const set = new Set(values)
          req.filters.push((row) => set.has(row[key]))
          return q
        },
        ilike(key, value) {
          const needle = String(value).toLowerCase()
          req.filters.push((row) => String(row[key] ?? '').toLowerCase() === needle)
          return q
        },
        order() {
          return q
        },
        range(a, b) {
          req.range = [a, b]
          return q
        },
        insert(payload) {
          req.insertPayload = payload
          return q
        },
        update(payload) {
          req.updatePayload = payload
          return q
        },
        async single() {
          const rows = executeWriteOrRead()
          if (rows.error) return { data: null, error: rows.error }
          return {
            data: rows.data.length === 1 ? { ...rows.data[0] } : null,
            error: rows.data.length === 1 ? null : { message: 'Not found' }
          }
        },
        async maybeSingle() {
          const rows = executeWriteOrRead()
          if (rows.error) return { data: null, error: rows.error }
          return { data: rows.data[0] ? { ...rows.data[0] } : null, error: null }
        },
        then(resolve, reject) {
          return Promise.resolve(executeWriteOrRead()).then(resolve, reject)
        }
      }

      function executeWriteOrRead() {
        if (req.insertPayload) {
          const list = tableRows(table)
          if (table === 'client_folders') {
            const dup = list.find(
              (f) =>
                f.module_id === req.insertPayload.module_id &&
                f.parent_id === req.insertPayload.parent_id &&
                f.name.toLowerCase() === req.insertPayload.name.toLowerCase()
            )
            if (dup) return { data: [], error: { message: 'duplicate key value' } }
            const row = { id: `fld-new-${++folderSeq}`, ...req.insertPayload }
            list.push(row)
            return { data: [row], error: null }
          }
          if (table === 'client_files') {
            const now = new Date().toISOString()
            const row = { deleted_at: null, created_at: now, updated_at: now, ...req.insertPayload }
            list.push(row)
            return { data: [row], error: null }
          }
        }
        if (req.updatePayload) {
          if (!allowUpdate) return { data: [], error: { message: 'RLS denied update' } }
          const matched = applyFilters()
          const now = new Date().toISOString()
          matched.forEach((row) => Object.assign(row, req.updatePayload, { updated_at: now }))
          return { data: matched.map((row) => ({ ...row })), error: null }
        }
        const matched = applyFilters().slice(req.range[0], req.range[1] + 1)
        return { data: matched.map((row) => ({ ...row })), error: null }
      }

      return q
    }
  }

  const folderContext = loadTs(
    'src/renderer/src/lib/clientFolderContext.ts',
    {
      '@renderer/lib/supabaseClient': { supabase },
      './attachments': attachments,
      './fileWorkspace': fileWorkspace
    },
    { File }
  )

  const driveTools = loadTs(
    'src/renderer/src/lib/clientDriveTools.ts',
    {
      '@renderer/lib/supabaseClient': { supabase },
      './clientFolderContext': folderContext,
      './fileWorkspace': fileWorkspace
    },
    { TextEncoder, File, Blob }
  )

  let changes = 0
  const ws = driveTools.createClientDriveWorkspace({
    clientId: 'client-1',
    clientName: 'Supergasbras',
    userId: 'user-1',
    modules: modules
      .filter((m) => m.client_id === 'client-1')
      .map((m) => ({ id: m.id, clientId: m.client_id, name: m.name, description: m.description })),
    selectedFolderId: options.selectedFolderId ?? null,
    attachmentFiles: options.attachmentFiles ?? [],
    onDriveChanged: () => {
      changes += 1
    }
  })

  const call = (name, args = {}) =>
    ws.tools.find((t) => t.name === name).execute(args, new AbortController().signal)

  return {
    ws,
    call,
    files,
    folders,
    storageBlobs,
    storageUploads,
    storageUpdates,
    getChanges: () => changes,
    setUser: (next) => {
      user = next
    },
    setAllowUpdate: (next) => {
      allowUpdate = next
    },
    setAllowUpload: (next) => {
      allowUpload = next
    }
  }
}

test('list_tree and list_files expose all client areas, nested folders, root files, aliases and exclude foreign/trashed files', async () => {
  const f = driveFixture()
  assert.equal(f.ws.active(), false)

  const tree = await f.call('list_tree')
  assert.equal(f.ws.active(), true)
  assert.equal(tree.clientName, 'Supergasbras')
  assert.equal(tree.totalDriveFiles, 4)
  assert.equal(tree.areas.length, 3)

  const efArea = tree.areas.find((a) => a.name === 'EFs')
  assert.equal(efArea.rootFileCount, 1)
  assert.equal(efArea.totalFileCount, 2)
  assert.deepEqual(
    Array.from(efArea.folders.map((folder) => folder.path)),
    ['EFs / SD', 'EFs / SD / Faturamento']
  )

  const efQuery = await f.call('list_files', { module: 'ef', nameQuery: 'ef_x' })
  assert.equal(efQuery.totalFiles, 1)
  assert.equal(efQuery.files[0].fileId, 'file-ef-x')
  assert.equal(efQuery.files[0].path, 'EFs / SD / Faturamento / EF_X_Faturamento.docx')

  const rootProg = await f.call('list_files', { module: 'Programas', folderId: 'root' })
  assert.equal(rootProg.totalFiles, 1)
  assert.equal(rootProg.files[0].name, 'README.md')

  const allFiles = await f.call('list_files', {})
  assert.equal(
    allFiles.files.some((item) => item.fileId === 'file-foreign' || item.fileId === 'file-trashed'),
    false
  )
})

test('search_files and read_file recover legacy truncated DOCX originals and read session attachments', async () => {
  const f = driveFixture({
    attachmentFiles: [
      {
        id: 'att-0',
        name: 'anexo.txt',
        path: 'Anexos / anexo.txt',
        load: async () => 'CONTEUDO DO ANEXO LOCAL'
      }
    ]
  })

  const searchVbrk = await f.call('search_files', { query: 'VBRK' })
  assert.equal(searchVbrk.matches.length, 1)
  assert.equal(searchVbrk.matches[0].fileId, 'file-prog-1')
  assert.equal(searchVbrk.matches[0].matchedBy, 'content')

  const searchEf = await f.call('search_files', { query: 'DOCX ORIGINAL', module: 'EFs' })
  assert.equal(searchEf.matches.length, 1)
  assert.equal(searchEf.matches[0].fileId, 'file-ef-x')

  const readEf = await f.call('read_file', { fileId: 'file-ef-x' })
  assert.equal(readEf.source, 'EF X COMPLETA EXTRAIDA DO DOCX ORIGINAL')
  assert.equal(readEf.complete, true)

  const readAtt = await f.call('read_file', { fileId: 'att-0' })
  assert.equal(readAtt.source, 'CONTEUDO DO ANEXO LOCAL')
  assert.equal(readAtt.complete, true)

  await assert.rejects(f.call('read_file', { fileId: 'file-foreign' }), /fora do drive/)
})

test('create_folder creates nested folders idempotently and write_file creates/updates text files safely', async () => {
  const f = driveFixture()

  const createdFolder = await f.call('create_folder', {
    module: 'Programas',
    path: 'Documentacao / SD'
  })
  assert.equal(createdFolder.status, 'folder_created')
  assert.equal(createdFolder.path, 'Programas / Documentacao / SD')
  assert.equal(f.getChanges(), 1)

  const reusedFolder = await f.call('create_folder', {
    module: 'Programas',
    path: 'documentacao/sd'
  })
  assert.equal(reusedFolder.status, 'folder_ready')
  assert.equal(reusedFolder.folderId, createdFolder.folderId)

  const createdDoc = await f.call('write_file', {
    module: 'Programas',
    folderPath: 'Documentacao / SD / Resumos',
    name: 'Resumo_EF_X.md',
    content: '# Resumo EF X\nDocumentação gerada pelo agente.'
  })
  assert.equal(createdDoc.status, 'file_created')
  assert.equal(createdDoc.path, 'Programas / Documentacao / SD / Resumos / Resumo_EF_X.md')
  assert.equal(f.storageUploads.length, 1)

  // Accidental overwrite without overwrite=true / fileId is rejected.
  await assert.rejects(
    f.call('write_file', {
      module: 'Programas',
      folderPath: 'Documentacao / SD / Resumos',
      name: 'Resumo_EF_X.md',
      content: '# Novo texto'
    }),
    /overwrite=true/
  )

  // Explicit update in place succeeds and is immediately readable.
  const updatedDoc = await f.call('write_file', {
    fileId: createdDoc.fileId,
    name: 'Resumo_EF_X.md',
    content: '# Resumo EF X v2\nAtualizado com regras de negócio.'
  })
  assert.equal(updatedDoc.status, 'file_updated')
  assert.equal(f.storageUpdates.length, 1)

  const reread = await f.call('read_file', { fileId: createdDoc.fileId })
  assert.match(reread.source, /Resumo EF X v2/)

  // Track written ABAP artifacts to prevent duplicate saving in HomeScreen.
  await f.call('write_file', {
    module: 'Programas',
    name: 'ZDOC_TEST.abap',
    content: "REPORT zdoc_test.\nWRITE: / 'OK'.\n"
  })
  assert.equal(f.ws.writtenAbapArtifacts().length, 1)
  assert.equal(f.ws.writtenAbapArtifacts()[0].name, 'ZDOC_TEST.abap')

  // Reject binary writes and protected EF template names.
  await assert.rejects(
    f.call('write_file', { module: 'EFs', name: 'nova_ef.docx', content: 'texto' }),
    /binários/
  )
  await assert.rejects(
    f.call('write_file', { module: 'EFs', name: 'default.docx', content: 'texto' }),
    /protegido/
  )
  await assert.rejects(
    f.call('write_file', { module: 'Programas', name: 'sem_extensao', content: 'texto' }),
    /Extensão não suportada/
  )

  // Member role without UPDATE permission gets a clear message.
  f.setAllowUpdate(false)
  await assert.rejects(
    f.call('write_file', {
      fileId: createdDoc.fileId,
      name: 'Resumo_EF_X.md',
      content: '# Tentativa membro'
    }),
    /Admin\/Proprietário/
  )

  // Account switch revokes all tools immediately.
  f.setUser('other-user')
  await assert.rejects(f.call('list_tree'), /conta mudou/)
})

test('runMcpToolLoop executes client drive read and write tools end-to-end', async () => {
  const f = driveFixture()
  let round = 0
  const replies = [
    {
      tool: 'workspace_list_files',
      input: { module: 'EFs', nameQuery: 'EF_X' }
    },
    {
      tool: 'workspace_read_file',
      input: { fileId: 'file-ef-x' }
    },
    {
      tool: 'workspace_write_file',
      input: {
        module: 'DTECs',
        folderPath: 'Documentacao',
        name: 'Doc_EF_X.md',
        content: '# Doc EF X\nBaseado em EF_X_Faturamento.docx.'
      }
    },
    {
      text: 'Li a EF_X_Faturamento.docx e salvei a documentação em DTECs / Documentacao / Doc_EF_X.md.'
    }
  ]

  const mcpRuntime = loadTs(
    'src/renderer/src/lib/mcpRuntime.ts',
    {
      './providerRecovery': {
        ...recovery,
        recoverProvider: (operation, options) =>
          recovery.recoverProvider(operation, { ...options, wait: async () => {} }),
        providerJson: (request, label, options) =>
          recovery.providerJson(request, label, { ...options, wait: async () => {} })
      },
      './imagePayload': {
        openAiTurn: (m) => m,
        claudeTurn: (m) => m,
        geminiTurn: (m) => ({ role: m.role, parts: [{ text: m.content }] })
      },
      '@renderer/lib/claudeModels': {
        ANTHROPIC_API_URL: 'https://provider.test',
        claudeHeaders: () => ({}),
        claudeToolLoopParams: () => ({}),
        claudeWebTools: () => []
      }
    },
    {
      window: {
        api: {
          mcp: {
            listResources: async () => [],
            onConfirmationPending: () => () => {},
            onConfirmationResolved: () => () => {},
            cancelTool: () => {}
          }
        }
      },
      fetch: async () => {
        const reply = replies[round++]
        return {
          ok: true,
          json: async () => ({
            content: reply.tool
              ? [{ type: 'tool_use', id: `call-${round}`, name: reply.tool, input: reply.input }]
              : [{ type: 'text', text: reply.text }]
          })
        }
      }
    }
  )

  const answers = []
  const events = []
  const evidence = await mcpRuntime.runMcpToolLoop({
    provider: 'claude',
    model: 'claude-sonnet-5-5',
    apiKey: 'test-key',
    messages: [{ role: 'user', content: 'Leia a EF X e documente no drive do cliente.' }],
    servers: [],
    workspace: f.ws,
    signal: new AbortController().signal,
    onAnswer: (text) => answers.push(text),
    onToolEvent: (event) => events.push(event)
  })

  assert.equal(answers.length, 1)
  assert.match(answers[0], /Doc_EF_X\.md/)
  assert.match(evidence, /1 gravado\(s\)\/atualizado\(s\) no drive/)
  assert.ok(f.files.some((file) => file.name === 'Doc_EF_X.md'))
  assert.ok(events.some((event) => event.toolName === 'write_file' && event.status === 'done'))
})
