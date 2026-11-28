import React, { useEffect, useMemo, useState } from "react";
import AppModal from "./AppModal";
import {
  BusinessVerification,
  VerificationField,
  VerificationRequirements,
  businessVerificationApi,
} from "../services/api";
import { reportError } from "../lib/errorModal";

/**
 * Business verification, start to finish, in one dialog:
 *   1. Business details (+ address)   -> creates the verification
 *   2. Documents (one upload each)    -> skipped where the address is enough
 *   3. Review and submit              -> pre-checked, then sent for review
 *
 * Everything the form asks for comes from the country's live requirements
 * (GET /api/business-verification/requirements), so it adapts per country.
 */

type Props = {
  open: boolean;
  country: string;
  countryName: string;
  organizationName?: string;
  ownerEmail?: string;
  /** Continue an existing draft / needs-changes verification. */
  existing?: BusinessVerification | null;
  onClose: () => void;
  onChanged: (verification: BusinessVerification) => void;
};

const MAX_BYTES = 10 * 1024 * 1024;

const OPTION_LABELS: Record<string, Record<string, string>> = {
  business_registration_identifier: {
    "UK:CRN": "UK Companies House number (CRN)",
    "US:EIN": "US Employer Identification Number (EIN)",
    "CA:CBN": "Canada Business Number",
    "AU:ACN": "Australian Company Number (ACN)",
    OTHER: "Other registration number",
  },
  business_identity: {
    DIRECT_CUSTOMER: "We use the number for our own business",
    INDEPENDENT_SOFTWARE_VENDOR: "We resell it inside our own software product",
  },
  is_subassigned: {
    NO: "No — it's for our own business",
    YES: "Yes — it's assigned to one of our customers",
  },
};

// Sensible answers for a business using its own Agently number.
const DEFAULTS: Record<string, string> = {
  business_identity: "DIRECT_CUSTOMER",
  is_subassigned: "NO",
};

const PERSON_FIELDS = new Set(["first_name", "last_name"]);

const readAsBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || "").replace(/^data:[^,]+,/, ""));
    reader.onerror = () => reject(new Error("That file couldn't be read."));
    reader.readAsDataURL(file);
  });

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-amber-400";
const labelClass = "block text-xs font-bold text-slate-600";

const Field: React.FC<{
  field: VerificationField;
  value: string;
  onChange: (value: string) => void;
}> = ({ field, value, onChange }) => (
  <label className="block">
    <span className={labelClass}>
      {field.label}
      {field.required ? "" : <span className="font-normal text-slate-400"> (optional)</span>}
    </span>
    {field.options?.length ? (
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">Choose…</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {OPTION_LABELS[field.key]?.[option] || option}
          </option>
        ))}
      </select>
    ) : (
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
        type={field.key === "email" ? "email" : field.key === "phone_number" ? "tel" : "text"}
        placeholder={field.key === "phone_number" ? "+447700900123" : undefined}
      />
    )}
    {field.help && !field.options?.length ? (
      <span className="mt-1 block text-[11px] leading-4 text-slate-400">{field.help}</span>
    ) : null}
  </label>
);

const BusinessVerificationWizard: React.FC<Props> = ({
  open,
  country,
  countryName,
  organizationName,
  ownerEmail,
  existing,
  onClose,
  onChanged,
}) => {
  const [requirements, setRequirements] = useState<VerificationRequirements | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [verification, setVerification] = useState<BusinessVerification | null>(existing || null);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [address, setAddress] = useState<Record<string, string>>({ country });
  const [docChoice, setDocChoice] = useState<Record<string, string>>({});
  const [docFields, setDocFields] = useState<Record<string, Record<string, string>>>({});
  const [docFiles, setDocFiles] = useState<Record<string, File | null>>({});
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setVerification(existing || null);
    setDone(false);
    setDetails({
      ...DEFAULTS,
      business_name: organizationName || "",
      email: ownerEmail || "",
      ...(existing?.details || {}),
    });
    setAddress({ country, ...(existing?.address || {}) });
    let cancelled = false;
    setLoading(true);
    businessVerificationApi
      .requirements(country)
      .then(({ requirements: next }) => {
        if (cancelled) return;
        setRequirements(next);
        const choices: Record<string, string> = {};
        for (const doc of next.documents) {
          const fileOption = doc.options.find((option) => option.needsFile);
          if (fileOption) choices[doc.key] = fileOption.type;
        }
        setDocChoice(choices);
      })
      .catch((error) => {
        if (!cancelled) {
          reportError(error);
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, country, existing?.id]);

  const step: "details" | "documents" | "done" = done
    ? "done"
    : verification
      ? "documents"
      : "details";

  /*
   * One upload per document TYPE covers every requirement that accepts that
   * type (the server merges what each needs into the one document), so a
   * company extract uploaded once can prove the name, address and ID number.
   */
  const coveringUpload = useMemo(() => {
    const docs = verification?.documents || [];
    return (requirement: VerificationRequirements["documents"][number]) =>
      docs.find((doc) => doc.requirement === requirement.key) ||
      docs.find((doc) => requirement.options.some((option) => option.type === doc.type)) ||
      null;
  }, [verification]);

  const fileRequirements = (requirements?.documents || []).filter((doc) => !doc.addressOnly);
  const allUploaded = fileRequirements.every((doc) => Boolean(coveringUpload(doc)));

  const saveDetails = async () => {
    if (!requirements) return;
    setBusy("details");
    try {
      const { verification: created } = await businessVerificationApi.create({
        country,
        numberType: "local",
        details,
        address: requirements.needsAddress ? address : undefined,
      });
      setVerification(created);
      onChanged(created);
    } catch (error) {
      reportError(error, "Check your business details");
    } finally {
      setBusy(null);
    }
  };

  const upload = async (requirementKey: string) => {
    if (!verification) return;
    const file = docFiles[requirementKey];
    const documentType = docChoice[requirementKey];
    if (!file || !documentType) {
      reportError("Choose a document type and a file first.");
      return;
    }
    if (file.size > MAX_BYTES) {
      reportError("Files must be 10 MB or smaller.");
      return;
    }
    setBusy(`doc-${requirementKey}`);
    try {
      const data = await readAsBase64(file);
      const { verification: updated } = await businessVerificationApi.uploadDocument(
        verification.id,
        {
          requirement: requirementKey,
          documentType,
          fields: docFields[requirementKey] || {},
          fileName: file.name,
          mimeType: file.type || "application/pdf",
          data,
        },
      );
      setVerification(updated);
      onChanged(updated);
      setDocFiles((current) => ({ ...current, [requirementKey]: null }));
    } catch (error) {
      reportError(error, "Upload didn't go through");
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!verification) return;
    setBusy("submit");
    try {
      const { verification: updated } = await businessVerificationApi.submit(verification.id);
      setVerification(updated);
      onChanged(updated);
      if (updated.status === "needs_changes") {
        reportError(
          updated.issues.length
            ? updated.issues.map((issue) => `• ${issue}`).join("\n")
            : "Some details don't meet this country's rules yet.",
          "A few things need fixing",
        );
      } else {
        setDone(true);
      }
    } catch (error) {
      reportError(error, "Couldn't submit yet");
    } finally {
      setBusy(null);
    }
  };

  const footer =
    step === "details" ? (
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void saveDetails()}
          disabled={!requirements || busy === "details"}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-black text-white hover:bg-amber-600 disabled:opacity-50"
        >
          {busy === "details" ? "Saving…" : "Continue"}
        </button>
      </div>
    ) : step === "documents" ? (
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">
          Finish later
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!allUploaded || busy === "submit"}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-black text-white hover:bg-amber-600 disabled:opacity-50"
          title={allUploaded ? undefined : "Upload every document first"}
        >
          {busy === "submit" ? "Checking and submitting…" : "Submit for review"}
        </button>
      </div>
    ) : (
      <div className="flex justify-end">
        <button type="button" onClick={onClose} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-black text-white">
          Done
        </button>
      </div>
    );

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title={`Verify your business for ${countryName} numbers`}
      description={
        step === "details"
          ? "Step 1 of 2 — business details. Phone regulators in this country require this once per business."
          : step === "documents"
            ? "Step 2 of 2 — documents. PDF, JPG or PNG, up to 10 MB each."
            : undefined
      }
      size="lg"
      footer={footer}
      closeOnBackdrop={false}
    >
      {loading || !requirements ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading what {countryName} requires…</div>
      ) : step === "done" ? (
        <div className="py-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <i className="fa-sharp fa-solid fa-check" aria-hidden="true" />
          </div>
          <p className="text-base font-black text-slate-900">Submitted for review</p>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
            Reviews usually take 1–3 business days. You'll get a notification and an
            email the moment it's decided, and you can follow the status on this page.
          </p>
        </div>
      ) : step === "details" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {requirements.businessFields.map((field) => (
              <Field
                key={field.key}
                field={field}
                value={details[field.key] || ""}
                onChange={(value) => setDetails((current) => ({ ...current, [field.key]: value }))}
              />
            ))}
            {!requirements.businessFields.some((field) => field.key === "business_name") && (
              <Field
                field={{ key: "business_name", label: "Business name", required: true }}
                value={details.business_name || ""}
                onChange={(value) => setDetails((current) => ({ ...current, business_name: value }))}
              />
            )}
          </div>
          {requirements.needsAddress && (
            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="text-sm font-black text-slate-900">Business address</p>
              <p className="mt-1 text-xs text-slate-500">
                {requirements.addressNote || "Your registered business address. A PO Box isn't accepted."}
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  ["street", "Street address"],
                  ["street2", "Apartment, suite, unit (optional)"],
                  ["city", "City / town"],
                  ["region", "State / county / region"],
                  ["postalCode", "Postcode"],
                ].map(([key, label]) => (
                  <label key={key} className="block">
                    <span className={labelClass}>{label}</span>
                    <input
                      value={address[key] || ""}
                      onChange={(e) => setAddress((current) => ({ ...current, [key]: e.target.value }))}
                      className={inputClass}
                    />
                  </label>
                ))}
                <label className="block">
                  <span className={labelClass}>Country (2-letter code)</span>
                  <input
                    value={address.country || ""}
                    maxLength={2}
                    onChange={(e) =>
                      setAddress((current) => ({ ...current, country: e.target.value.toUpperCase() }))
                    }
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {verification?.status === "needs_changes" && verification.issues.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-black">Fix these, then submit again:</p>
              <ul className="mt-1 list-disc pl-5">
                {verification.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
          {requirements.documents.map((doc) => {
            const done = coveringUpload(doc);
            const coveredElsewhere = Boolean(done && done.requirement !== doc.key);
            if (doc.addressOnly) {
              return (
                <div key={doc.key} className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                  <i className="fa-sharp fa-solid fa-circle-check mt-0.5 text-emerald-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-black text-slate-900">{doc.label}</p>
                    <p className="text-xs text-slate-500">Covered by the business address you entered.</p>
                  </div>
                </div>
              );
            }
            const choice = doc.options.find((option) => option.type === docChoice[doc.key]);
            const extraFields = (choice?.fields || []).filter(
              (field) => !field.auto && !(PERSON_FIELDS.has(field.key) && details[field.key]),
            );
            return (
              <div key={doc.key} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-black text-slate-900">{doc.label}</p>
                    {doc.help ? <p className="mt-0.5 text-xs leading-5 text-slate-500">{doc.help}</p> : null}
                  </div>
                  {done ? (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                      ✓ Uploaded
                    </span>
                  ) : null}
                </div>
                {done ? (
                  <p className="mt-2 text-xs text-slate-500">
                    {coveredElsewhere ? "Covered by the " : ""}
                    {done.label}
                    {done.fileName ? ` · ${done.fileName}` : ""}
                    {coveredElsewhere
                      ? " you already uploaded — nothing more needed here."
                      : " — upload again below to replace it."}
                  </p>
                ) : null}
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className={labelClass}>Document type</span>
                    <select
                      value={docChoice[doc.key] || ""}
                      onChange={(e) => setDocChoice((current) => ({ ...current, [doc.key]: e.target.value }))}
                      className={inputClass}
                    >
                      {doc.options
                        .filter((option) => option.needsFile)
                        .map((option) => (
                          <option key={option.type} value={option.type}>
                            {option.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className={labelClass}>File</span>
                    <input
                      type="file"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) =>
                        setDocFiles((current) => ({ ...current, [doc.key]: e.target.files?.[0] || null }))
                      }
                      className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-bold"
                    />
                  </label>
                  {extraFields.map((field) => (
                    <Field
                      key={field.key}
                      field={{ ...field, required: true }}
                      value={docFields[doc.key]?.[field.key] || ""}
                      onChange={(value) =>
                        setDocFields((current) => ({
                          ...current,
                          [doc.key]: { ...(current[doc.key] || {}), [field.key]: value },
                        }))
                      }
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void upload(doc.key)}
                  disabled={!docFiles[doc.key] || busy === `doc-${doc.key}`}
                  className="mt-3 rounded-xl border border-slate-300 px-4 py-2 text-xs font-black text-slate-700 hover:border-amber-300 disabled:opacity-40"
                >
                  {busy === `doc-${doc.key}` ? "Uploading…" : done ? "Replace file" : "Upload"}
                </button>
              </div>
            );
          })}
          {fileRequirements.length === 0 && (
            <p className="text-sm text-slate-500">
              No uploads needed for {countryName} — just submit for review.
            </p>
          )}
        </div>
      )}
    </AppModal>
  );
};

export default BusinessVerificationWizard;
