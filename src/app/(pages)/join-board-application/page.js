import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const preferredContactOptions = ["Email", "Phone", "Text"];

const bestContactTimes = ["Morning", "Afternoon", "Evening"];

const boardOptions = ["Young Professionals", "Advisory", "Fundraising"];

export default function JoinBoardApplicationPage() {
  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-[#f8f6f1] font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white">
      <SiteHeader />

      <main className="pt-28 pb-16 lg:pt-40 lg:pb-24">
        <div className="mx-auto max-w-5xl px-6 lg:px-10">
          <div className="ll-heading-col mb-10 border-l-4 border-[#D89B2B] bg-white p-6 sm:p-8">
            <p className="mb-3 text-sm font-bold uppercase tracking-[0.24em] text-[#D89B2B]">Board Application {currentYear}</p>
            <h1 className="ll-display-md font-black uppercase tracking-tight text-[#344059]">Join a Board Application</h1>
            <p className="mt-6 text-sm leading-relaxed text-gray-600 sm:text-base">
              Thank you for your interest in serving with Legacy Leaders. Please complete this form in one sitting. Fields marked
              with an asterisk are required.
            </p>
          </div>

          <form className="space-y-10" action="#" method="post" encType="multipart/form-data">
            <section className="bg-white p-6 sm:p-8 border border-[#344059]/10">
              <h2 className="text-sm font-bold uppercase tracking-[0.24em] text-[#D89B2B]">Contact Information</h2>
              <p className="mt-3 text-sm text-gray-600">Please provide your detailed contact information below.</p>

              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="fullName">
                    First and Last Name *
                  </label>
                  <input id="fullName" name="fullName" type="text" required className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm" />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="address1">
                    Full Address with Apartment Number (if applicable) *
                  </label>
                  <input id="address1" name="address1" type="text" required className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="cityStateZip">
                    City, State, Zip Code *
                  </label>
                  <input id="cityStateZip" name="cityStateZip" type="text" required className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm" />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="phone">
                    Best Phone Number *
                  </label>
                  <input id="phone" name="phone" type="tel" required className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm" />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="bestEmail">
                    Best Email Address *
                  </label>
                  <input id="bestEmail" name="bestEmail" type="email" required className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm" />
                </div>
              </div>

              <div className="mt-6">
                <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#344059]">
                  Preferred Form of Contact (Select all that apply) *
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {preferredContactOptions.map((option) => (
                    <label key={option} className="flex items-center gap-3 text-sm text-gray-700">
                      <input type="checkbox" name="preferredContact" value={option} className="h-4 w-4 accent-[#D89B2B]" />
                      {option}
                    </label>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#344059]">Best Time to Contact You *</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {bestContactTimes.map((time) => (
                    <label key={time} className="flex items-center gap-3 text-sm text-gray-700">
                      <input type="radio" name="bestTimeToContact" value={time} className="h-4 w-4 accent-[#D89B2B]" required />
                      {time}
                    </label>
                  ))}
                </div>
              </div>
            </section>

            <section className="bg-white p-6 sm:p-8 border border-[#344059]/10">
              <h2 className="text-sm font-bold uppercase tracking-[0.24em] text-[#D89B2B]">Board Interest</h2>

              <div className="mt-6">
                <p className="mb-3 text-sm font-bold uppercase tracking-widest text-[#344059]">What board are you interested in joining? *</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {boardOptions.map((option) => (
                    <label key={option} className="flex items-center gap-3 text-sm text-gray-700">
                      <input type="radio" name="boardInterest" value={option} className="h-4 w-4 accent-[#D89B2B]" required />
                      {option}
                    </label>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <label className="mb-2 block text-sm font-bold uppercase tracking-widest text-[#344059]" htmlFor="boardWhyAndSkills">
                  Why do you want to join this board and what skills can you offer? *
                </label>
                <textarea
                  id="boardWhyAndSkills"
                  name="boardWhyAndSkills"
                  rows={5}
                  required
                  className="w-full border border-[#344059]/15 bg-[#f8f6f1] px-4 py-3 text-sm"
                />
              </div>
            </section>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-medium text-gray-500">* Required fields</p>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-3 bg-[#344059] px-8 py-3 text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-[#D89B2B]"
              >
                Submit Application
              </button>
            </div>
          </form>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
