"use client";

import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DeleteDialog, type SettingsToast } from "@/components/settings/delete-dialog";

const DANGER_ZONE_TITLE = "Danger Zone";
const DANGER_ZONE_SUMMARY =
  "Delete your board and everything the app saved about you.";
const DANGER_ZONE_DESCRIPTION =
  "Permanently deletes your board and everything the app saved about you.";
const DELETE_EXPLANATION =
  "Removes everything, including your board. This cannot be undone.";
const DELETE_TRIGGER_LABEL = "Delete all my data";

interface DangerZoneProps {
  onToast: (toast: SettingsToast) => void;
}

export function DangerZone({ onToast }: DangerZoneProps) {
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <>
      <Card className="border-rose-500 bg-white shadow-2xs">
        <Collapsible defaultOpen={false}>
          <CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl px-6 py-4 text-left transition-colors hover:bg-rose-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 focus-visible:ring-offset-white">
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base font-semibold leading-none tracking-tight text-[#BE123C]">
                {DANGER_ZONE_TITLE}
              </h2>
              <p className="text-xs text-[#4B5563]">{DANGER_ZONE_SUMMARY}</p>
            </div>
            <ChevronDown
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#BE123C] transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>

          <CollapsibleContent className="border-t border-rose-200 px-6 pt-4 pb-6">
            <div className="space-y-4">
              <p className="text-sm text-[#4B5563]">
                {DANGER_ZONE_DESCRIPTION}
              </p>
              <div className="space-y-1.5">
                <Button
                  variant="destructive"
                  onClick={() => setDialogOpen(true)}
                  className="bg-[#BE123C] text-white hover:bg-[#9F1239] focus-visible:outline-[#BE123C]"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                  <span>{DELETE_TRIGGER_LABEL}</span>
                </Button>
                <p className="text-xs text-[#4B5563]">{DELETE_EXPLANATION}</p>
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      <DeleteDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onToast={onToast}
      />
    </>
  );
}
