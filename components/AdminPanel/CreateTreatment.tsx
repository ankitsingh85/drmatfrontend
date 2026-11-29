"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import styles from "@/styles/clinicdashboard/clinicservices.module.css";
import "react-quill/dist/quill.snow.css";
import { API_URL } from "@/config/api";

const ReactQuill = dynamic(() => import("react-quill"), { ssr: false });

interface Clinic {
  _id: string;
  clinicName: string;
}

interface ServiceCategory {
  _id: string;
  name: string;
}

interface ClinicPricingInput {
  payableAmount: string;
  gstPercent: string;
}

export default function CreateTreatmentPlan() {
const [selectedClinics,setSelectedClinics]
=useState<string[]>([]);
  // Per-clinic payable amount + GST %, keyed by clinic id.
  const [clinicPricing, setClinicPricing] = useState<
    Record<string, ClinicPricingInput>
  >({});
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategory[]>(
    []
  );
const [serviceCategory,setServiceCategory]
=
useState<string[]>([]);

  const [treatmentName, setTreatmentName] = useState("");
  const [description, setDescription] = useState("");

  const [treatmentImages, setTreatmentImages] = useState<File[]>([]);
  const [beforeImages, setBeforeImages] = useState<File[]>([]);
  const [afterImages, setAfterImages] = useState<File[]>([]);
  const [shortReelUrl, setShortReelUrl] = useState("");



  const [mrp, setMrp] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [pricePerSession, setPricePerSession] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");

  const [sessions, setSessions] = useState("");
  const [duration, setDuration] = useState("");
  const [validity, setValidity] = useState("");
  const [technologyUsed, setTechnologyUsed] = useState("");

  const [gender, setGender] = useState<"Unisex" | "Male" | "Female">("Unisex");
  const [promoCode, setPromoCode] = useState("");

  const [addToCart, setAddToCart] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [notification, setNotification] = useState("");
  const numericFields = new Set([
    "mrp",
    "offerPrice",
    "pricePerSession",
    "discountPercent",
    "sessions",
  ]);
  const textOnlyRegex = /^[A-Za-z ]+$/;

  const isValidUrl = (value: string) => {
    try {
      const parsed = new URL(value.trim());
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const fetchClinics = async () => {
      try {
        const res = await fetch(`${API_URL}/clinics`);
        const data = await res.json();
        if (Array.isArray(data)) {
          setClinics(data);
         if (data.length > 0) {

 setSelectedClinics((prev)=>
 prev.length ? prev : [data[0]._id]
 );

}
        }
      } catch (error) {
        console.error("Failed to fetch clinics", error);
      }
    };

    fetchClinics();
  }, []);

  useEffect(() => {
    const fetchServiceCategories = async () => {
      try {
        const res = await fetch(`${API_URL}/service-categories`);
        const data = await res.json();
        if (Array.isArray(data)) {
          setServiceCategories(data);
         setServiceCategory((prev)=>
prev.length ? prev : []
);
        }
      } catch (error) {
        console.error("Failed to fetch service categories", error);
      }
    };

    fetchServiceCategories();
  }, []);

  const toggleClinic = (clinicId: string) => {
    setSelectedClinics((prev) =>
      prev.includes(clinicId)
        ? prev.filter((id) => id !== clinicId)
        : [...prev, clinicId]
    );
  };

  const handleClinicPricingChange = (
    clinicId: string,
    field: keyof ClinicPricingInput,
    value: string
  ) => {
    // Allow digits with an optional decimal part (up to 2 places).
    const cleaned = value.replace(/[^\d.]/g, "");
    if (cleaned && !/^\d*\.?\d{0,2}$/.test(cleaned)) return;
    setClinicPricing((prev) => ({
      ...prev,
      [clinicId]: {
        payableAmount: prev[clinicId]?.payableAmount ?? "",
        gstPercent: prev[clinicId]?.gstPercent ?? "",
        [field]: cleaned,
      },
    }));
    setNotification("");
  };

  const toggleServiceCategory = (categoryName: string) => {
    setServiceCategory((prev) =>
      prev.includes(categoryName)
        ? prev.filter((name) => name !== categoryName)
        : [...prev, categoryName]
    );
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "treatmentImages" | "beforeImages" | "afterImages"
  ) => {
    const files = Array.from(e.target.files || []);
    if (type === "treatmentImages") {
      setTreatmentImages(files);
      return;
    }
    if (type === "beforeImages") {
      setBeforeImages(files);
      return;
    }
    setAfterImages(files);
  };

  const handleTextChange = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    value: string
  ) => {
    setter(value);
    setNotification("");
  };

  const handleNumericChange = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    value: string
  ) => {
    setter(value.replace(/\D/g, ""));
    setNotification("");
  };

  const quillModules = useMemo(
    () => ({
      toolbar: [
        ["bold", "italic", "underline"],
        [{ list: "ordered" }, { list: "bullet" }],
        ["link"],
        ["clean"],
      ],
    }),
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Only Treatment Plan Name, Treatment Category and Offer Price are
    // mandatory — everything else is optional.
    if (!treatmentName.trim()) {
      setNotification("Treatment plan name is required.");
      return;
    }
    if (!textOnlyRegex.test(treatmentName.trim())) {
      setNotification("Treatment plan name should contain only letters and spaces.");
      return;
    }
    if (serviceCategory.length === 0) {
      setNotification("Please select a treatment category.");
      return;
    }
    if (!offerPrice.trim()) {
      setNotification("Offer price is required.");
      return;
    }
    if (shortReelUrl.trim() && !isValidUrl(shortReelUrl)) {
      setNotification("Treatment short reel must be a valid URL.");
      return;
    }
    if (
      (mrp && !/^\d+$/.test(mrp)) ||
      !/^\d+$/.test(offerPrice) ||
      (discountPercent && !/^\d+$/.test(discountPercent)) ||
      (sessions && !/^\d+$/.test(sessions))
    ) {
      setNotification("Numeric fields must contain numbers only.");
      return;
    }
    for (const clinicId of selectedClinics) {
      const gst = clinicPricing[clinicId]?.gstPercent;
      if (gst && Number(gst) > 100) {
        const name =
          clinics.find((c) => c._id === clinicId)?.clinicName || "a clinic";
        setNotification(`GST % for ${name} cannot exceed 100.`);
        return;
      }
    }

    try {
      const formData = new FormData();

      formData.append("treatmentName", treatmentName.trim());
formData.append(
"clinic",
JSON.stringify(selectedClinics)
);
      formData.append(
        "clinicPricing",
        JSON.stringify(
          selectedClinics.map((clinicId) => ({
            clinic: clinicId,
            payableAmount: clinicPricing[clinicId]?.payableAmount ?? "",
            gstPercent: clinicPricing[clinicId]?.gstPercent ?? "",
          }))
        )
      );
      formData.append("description", description);
      formData.append("shortReelUrl", shortReelUrl);
   formData.append(
"serviceCategory",
JSON.stringify(serviceCategory)
);
      formData.append("mrp", mrp);
      formData.append("offerPrice", offerPrice);
      formData.append("pricePerSession", pricePerSession);
      formData.append("discountPercent", discountPercent);
      formData.append("sessions", sessions);
      formData.append("duration", duration);
      formData.append("validity", validity);
      formData.append("technologyUsed", technologyUsed);
      formData.append("gender", gender);
      formData.append("promoCode", promoCode);
      formData.append("addToCart", String(addToCart));
      formData.append("isActive", String(isActive));
      treatmentImages.forEach((file) => formData.append("treatmentImages", file));
      beforeImages.forEach((file) => formData.append("beforeImages", file));
      afterImages.forEach((file) => formData.append("afterImages", file));

      const res = await fetch(`${API_URL}/treatment-plans`, {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        setNotification("Treatment plan created successfully");
        window.dispatchEvent(new Event("admin-dashboard:create-success"));
        return;
      }

      let message = "Failed to create treatment plan";
      try {
        const raw = await res.text();
        if (raw) {
          try {
            const data = JSON.parse(raw);
            message = data?.message || data?.error || message;
          } catch {
            message = raw;
          }
        }
      } catch {
        // Keep the fallback message.
      }
      setNotification(message);
    } catch (error) {
      console.error("Create treatment plan request failed", error);
      setNotification("Network error while creating treatment plan");
    }
  };

  return (
    <div className={styles.container}>
      {/* <h1 className={styles.heading}>Create Treatment Plan</h1> */}

      {notification && <div className={styles.notification}>{notification}</div>}

      <form className={styles.form} onSubmit={handleSubmit}>
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Basic Information</h2>

          <div className={styles.field}>
            <label>
              Treatment Plan Name<span className={styles.required}>*</span>
            </label>
            <input
              value={treatmentName}
              onChange={(e) => handleTextChange(setTreatmentName, e.target.value)}
              className={styles.input}
              required
              pattern="[A-Za-z ]+"
              title="Use letters and spaces only"
            />
          </div>

          <div className={styles.field}>
            <label>Select Clinic (select one or more)</label>
            <div className={styles.chipScrollBox}>
              <div className={styles.chipRow}>
                {clinics.length === 0 && (
                  <p className={styles.chipEmpty}>No clinics found.</p>
                )}
                {clinics.map((clinic) => {
                  const selected = selectedClinics.includes(clinic._id);
                  return (
                    <button
                      key={clinic._id}
                      type="button"
                      onClick={() => toggleClinic(clinic._id)}
                      className={`${styles.chip} ${
                        selected ? styles.chipSelected : ""
                      }`}
                    >
                      {clinic.clinicName}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {selectedClinics.length > 0 && (
            <div className={styles.fullField}>
              <label>Clinic Pricing</label>
              <div className={styles.clinicPricingList}>
                <div
                  className={`${styles.clinicPricingRow} ${styles.clinicPricingHeader}`}
                >
                  <span>Clinic</span>
                  <span>Payable Amount (₹)</span>
                  <span>GST %</span>
                </div>
                {selectedClinics.map((clinicId) => {
                  const clinic = clinics.find((c) => c._id === clinicId);
                  if (!clinic) return null;
                  const pricing = clinicPricing[clinicId];
                  return (
                    <div key={clinicId} className={styles.clinicPricingRow}>
                      <span className={styles.clinicPricingName}>
                        {clinic.clinicName}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 5000"
                        aria-label={`Payable amount for ${clinic.clinicName}`}
                        className={styles.input}
                        value={pricing?.payableAmount ?? ""}
                        onChange={(e) =>
                          handleClinicPricingChange(
                            clinicId,
                            "payableAmount",
                            e.target.value
                          )
                        }
                      />
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 18"
                        aria-label={`GST % for ${clinic.clinicName}`}
                        className={styles.input}
                        value={pricing?.gstPercent ?? ""}
                        onChange={(e) =>
                          handleClinicPricingChange(
                            clinicId,
                            "gstPercent",
                            e.target.value
                          )
                        }
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className={styles.fullField}>
            <label>Plan Description</label>
            <div className={styles.quillWrapper}>
              <ReactQuill
                value={description}
                onChange={(value) => handleTextChange(setDescription, value)}
                modules={quillModules}
              />
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Media & Visuals</h2>

          <div className={styles.field}>
            <label>Treatment Short Reel URL</label>
            <input
              type="url"
              value={shortReelUrl}
              onChange={(e) => handleTextChange(setShortReelUrl, e.target.value)}
              className={styles.input}
            />
          </div>

          <div className={styles.field}>
            <label>Treatment Images</label>
            <input
              type="file"
              multiple
              className={styles.fileInput}
              onChange={(e) => handleFileChange(e, "treatmentImages")}
            />
          </div>

          <div className={styles.field}>
            <label>Before Images</label>
            <input
              type="file"
              multiple
              className={styles.fileInput}
              onChange={(e) => handleFileChange(e, "beforeImages")}
            />
          </div>

          <div className={styles.field}>
            <label>After Images</label>
            <input
              type="file"
              multiple
              className={styles.fileInput}
              onChange={(e) => handleFileChange(e, "afterImages")}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Category</h2>

          <div className={styles.field}>
            <label>
              Treatment Category<span className={styles.required}>*</span>
            </label>
            <div className={styles.chipScrollBox}>
              <div className={styles.chipRow}>
                {serviceCategories.map((category) => {
                  const selected = serviceCategory.includes(category.name);
                  return (
                    <button
                      key={category._id}
                      type="button"
                      onClick={() => toggleServiceCategory(category.name)}
                      className={`${styles.chip} ${
                        selected ? styles.chipSelected : ""
                      }`}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>
            </div>
            {serviceCategory.length > 0 && (
              <p className={styles.chipHint}>
                Selected: {serviceCategory.join(", ")}
              </p>
            )}
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Pricing</h2>

          <div className={styles.field}>
            <label>Gross Price (MRP)</label>
            <input
              type="text"
              className={styles.input}
              value={mrp}
              onChange={(e) => handleNumericChange(setMrp, e.target.value)}
              inputMode="numeric"
              pattern="[0-9]*"
            />
          </div>

          <div className={styles.field}>
            <label>
              Offer Price (Incl. Taxes)<span className={styles.required}>*</span>
            </label>
            <input
              type="text"
              className={styles.input}
              value={offerPrice}
              onChange={(e) => handleNumericChange(setOfferPrice, e.target.value)}
              inputMode="numeric"
              pattern="[0-9]*"
              required
            />
          </div>

          <div className={styles.field}>
            <label>Price Per Session (Optional)</label>
            <input
              type="text"
              className={styles.input}
              value={pricePerSession}
              onChange={(e) =>
                handleNumericChange(setPricePerSession, e.target.value)
              }
              inputMode="numeric"
              pattern="[0-9]*"
            />
          </div>

          <div className={styles.field}>
            <label>Discount %</label>
            <input
              type="text"
              className={styles.input}
              value={discountPercent}
              onChange={(e) =>
                handleNumericChange(setDiscountPercent, e.target.value)
              }
              inputMode="numeric"
              pattern="[0-9]*"
            />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Treatment Details</h2>

          <div className={styles.field}>
            <label>No. of Sessions</label>
            <input
              type="text"
              className={styles.input}
              value={sessions}
              onChange={(e) => handleNumericChange(setSessions, e.target.value)}
              inputMode="numeric"
              pattern="[0-9]*"
            />
          </div>

          <div className={styles.field}>
            <label>Treatment Duration</label>
            <input
              className={styles.input}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Validity Period</label>
            <input
              className={styles.input}
              value={validity}
              onChange={(e) => setValidity(e.target.value)}
            />
          </div>

          <div className={styles.field}>
            <label>Technology Used</label>
            <input
              className={styles.input}
              value={technologyUsed}
              onChange={(e) => setTechnologyUsed(e.target.value)}
            />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Meta & Admin</h2>

          <div className={styles.field}>
            <label>Gender Specific</label>
            <select
              className={styles.select}
              value={gender}
              onChange={(e) =>
                setGender(e.target.value as "Unisex" | "Male" | "Female")
              }
            >
              <option value="Unisex">Unisex</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          <div className={styles.field}>
            <label>Promo Code</label>
            <input
              className={styles.input}
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
            />
          </div>

          <div className={styles.switchRow}>
            <label>
              <input
                type="checkbox"
                checked={addToCart}
                onChange={() => setAddToCart(!addToCart)}
              />
              Add to Cart
            </label>

            <label>
              <input
                type="checkbox"
                checked={isActive}
                onChange={() => setIsActive(!isActive)}
              />
              Active
            </label>
          </div>
        </section>

        <button type="submit" className={styles.submitBtn}>
          Create Treatment Plan
        </button>
      </form>
    </div>
  );
}
