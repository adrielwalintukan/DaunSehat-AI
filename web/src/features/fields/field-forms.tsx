"use client";

import { useActionState } from "react";

import { CROP_NAME, type Crop } from "../scan/catalog";
import { createField, renameField, type FormState } from "./actions";

const CROPS = Object.entries(CROP_NAME) as [Crop, string][];

function Fields({
  prefix,
  name,
  crop,
}: {
  prefix: string;
  name?: string;
  crop?: Crop;
}) {
  const key = prefix;
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
      <div className="space-y-1">
        <label htmlFor={`name-${key}`} className="block text-sm text-ink">
          Nama lahan
        </label>
        <input
          id={`name-${key}`}
          name="name"
          required
          maxLength={60}
          defaultValue={name}
          placeholder="Mis. Sawah dekat sungai"
          className="min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 text-ink"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor={`crop-${key}`} className="block text-sm text-ink">
          Tanaman
        </label>
        <select
          id={`crop-${key}`}
          name="crop"
          defaultValue={crop ?? "rice"}
          className="min-h-11 w-full rounded-card border border-rule-2 bg-paper px-3 text-ink"
        >
          {CROPS.map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function Message({ state }: { state: FormState }) {
  if (state.error)
    return (
      <p role="alert" className="rounded-card bg-clay p-3 text-sm">
        {state.error}
      </p>
    );
  return null;
}

export function NewFieldForm() {
  const [state, action, pending] = useActionState(createField, {});
  return (
    <form action={action} className="space-y-3">
      <Fields prefix="new" />
      <Message state={state} />
      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Menyimpan…" : "Tambah lahan"}
      </button>
    </form>
  );
}

export function EditFieldForm({
  id,
  name,
  crop,
}: {
  id: string;
  name: string;
  crop: Crop;
}) {
  const [state, action, pending] = useActionState(renameField, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Fields prefix={id} name={name} crop={crop} />
      <Message state={state} />
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan perubahan"}
      </button>
    </form>
  );
}
