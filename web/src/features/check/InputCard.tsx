// The input card (spec FR-007 to FR-011; contracts/ui.md §3.1): two tabs, "Goods description" first, then "Upload file".
// Both panels stay mounted, so the typed descriptions and the waiting file are kept while the other tab shows; they
// live above the shell (unsentInput.tsx, provided in App.tsx), so they survive a lost session, the notice that the API
// cannot be reached, the password gate and a visit to Admin (data-model.md §4).
import { useState } from "react"

import type { SessionView } from "@/api/types"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TAB_GOODS, TAB_UPLOAD } from "@/lib/copy"

import { GoodsBox } from "./GoodsBox"
import { CARD } from "./styles"
import { UploadTab } from "./UploadTab"

// Base UI marks the open tab with data-active; the line variant drops the default variant's raised look.
const TAB = "h-auto min-h-11 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-0.5 py-3 font-medium text-ink-3 shadow-none after:hidden hover:text-ink data-active:border-ink data-active:bg-transparent data-active:text-ink focus-visible:shadow-focus focus-visible:outline-none"

export function InputCard({ session, snapshotCaption }: { session: SessionView; snapshotCaption: string }) {
  const [tab, setTab] = useState("goods")
  return (
    <div data-testid="input-card" className={CARD}>
      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList aria-label="Input" variant="line"
          className="h-auto w-full justify-start gap-5 rounded-none border-b border-line-soft bg-transparent px-[18px] py-0 group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="goods" data-testid="tab-goods" className={TAB}>{TAB_GOODS}</TabsTrigger>
          <TabsTrigger value="upload" data-testid="tab-upload" className={TAB}>{TAB_UPLOAD}</TabsTrigger>
        </TabsList>
        <TabsContent value="goods" keepMounted>
          <GoodsBox session={session} snapshotCaption={snapshotCaption} />
        </TabsContent>
        <TabsContent value="upload" keepMounted>
          <UploadTab session={session} snapshotCaption={snapshotCaption} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
