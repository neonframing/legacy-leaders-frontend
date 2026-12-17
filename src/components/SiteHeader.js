"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import { Menu, X, ChevronDown } from "lucide-react";

import BrandLogo from "@/components/BrandLogo";

const adminStatusCache = new Map();

function HeaderButton({
  children,
  variant = "primary",
  size = "default",
  className = "",
  href,
  onClick,
}) {
  const baseStyle =
    "inline-flex cursor-pointer items-center justify-center whitespace-nowrap border font-semibold uppercase transition-all duration-300";
  const sizes = {
    default: "px-6 py-3 text-sm tracking-wider",
    compact:
      "h-9 px-3.5 text-[11px] font-bold leading-none tracking-[0.16em] sm:px-4 sm:text-xs",
  };
  const variants = {
    primary: "border-[#D89B2B] bg-[#D89B2B] text-white hover:bg-transparent hover:text-[#D89B2B]",
    secondary: "border-[#344059] bg-[#344059] text-white hover:bg-transparent hover:text-[#344059]",
    outline: "border-[#344059] bg-transparent text-[#344059] hover:bg-[#344059] hover:text-white",
    outlineWhite: "border-white bg-transparent text-white hover:bg-white hover:text-[#344059]",
  };

  const combinedStyles = `${baseStyle} ${sizes[size]} ${variants[variant]} ${className}`;

  if (href) {
    return (
      <Link href={href} className={combinedStyles} onClick={onClick}>
        {children}
      </Link>
    );
  }

  return (
    <button type="button" className={combinedStyles} onClick={onClick}>
      {children}
    </button>
  );
}

function buildNavLinks(signedIn, isAdmin, onLogout) {
  return [
    {
      name: "Our Story",
      href: "/our-story",
      subLinks: [
        { name: "About Us", href: "/our-story" },
        { name: "Our History", href: "/our-story#our-history" },
        { name: "Leadership", href: "/our-story#leadership" },
        { name: "Sneaker Gala", href: "/our-story#sneaker-gala" },
      ],
    },
    {
      name: "Our Programs",
      href: "/our-programs",
      subLinks: [
        { name: "Legacy Fellows", href: "/our-programs#legacy-fellows" },
        { name: "Legacy Mentors", href: "/our-programs#legacy-mentors" },
        { name: "Legacy Coaching", href: "/our-programs#legacy-coaching" },
      ],
    },
    {
      name: "Get Involved",
      href: "/get-involved",
      subLinks: [
        { name: "Volunteer", href: "/get-involved#volunteer" },
        { name: "Request an Intern", href: "/get-involved#request-intern" },
        { name: "Donate", href: "/get-involved#legacy-donor" },
      ],
    },
    {
      name: "Blog",
      href: "/blog",
    },
    signedIn
      ? {
          name: "Logout",
          onClick: onLogout,
          ...(isAdmin
            ? {
                subLinks: [
                  { name: "Fellows", href: "/fellows" },
                  { name: "Mentors", href: "/mentors" },
                ],
              }
            : {}),
        }
      : {
          name: "Login",
          href: "/fellows",
          subLinks: [
            { name: "Fellows", href: "/fellows" },
            { name: "Mentors", href: "/mentors" },
          ],
        },
    {
      name: "Contact Us",
      href: "/contact-us",
    },
  ];
}

export default function SiteHeader() {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const signedIn = Boolean(isLoaded && isSignedIn);
  const metaIsAdmin = user?.publicMetadata?.isAdmin === true;

  const [verifiedAdmin, setVerifiedAdmin] = useState(() =>
    userId && adminStatusCache.has(userId) ? adminStatusCache.get(userId) : false
  );
  const isAdmin = signedIn && (metaIsAdmin || (userId && adminStatusCache.get(userId)) || verifiedAdmin);

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null); // Tracks which desktop dropdown is open
  const [expandedMobileSection, setExpandedMobileSection] = useState(null); // Tracks which mobile accordion is open
  
  const navMenuRef = useRef(null);

  // Handle Navbar styling on scroll
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Handle clicking outside of dropdowns to close them
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (navMenuRef.current && !navMenuRef.current.contains(event.target)) {
        setActiveDropdown(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Lock background scroll while mobile fullscreen menu is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  // Verify admin status against Supabase public.admins once per signed-in user session
  useEffect(() => {
    if (!signedIn || !userId) return;
    if (metaIsAdmin) {
      adminStatusCache.set(userId, true);
      return;
    }
    if (adminStatusCache.has(userId)) {
      return;
    }

    let cancelled = false;
    fetch("/api/admin/status")
      .then((res) => (res.ok ? res.json() : { isAdmin: false }))
      .then((data) => {
        const flag = Boolean(data?.isAdmin);
        adminStatusCache.set(userId, flag);
        if (!cancelled) setVerifiedAdmin(flag);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [signedIn, userId, metaIsAdmin]);

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    setExpandedMobileSection(null);
  };

  const handleLogout = () => {
    adminStatusCache.clear();
    setVerifiedAdmin(false);
    setActiveDropdown(null);
    closeMobileMenu();
    signOut({ redirectUrl: "/" });
  };

  const navLinks = buildNavLinks(signedIn, isAdmin, handleLogout);

  return (
    <header className="fixed top-0 z-50 w-full">
      <div
        className={`relative z-50 w-full transition-all duration-300 ${
          mobileMenuOpen
            ? `border-b border-gray-100 bg-white ${isScrolled ? "py-3" : "py-4"}`
            : isScrolled
              ? "bg-white py-3 shadow-sm lg:py-4"
              : "bg-white/95 py-4 lg:py-6"
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 sm:px-6">
          <Link href="/" className="flex-shrink-0" onClick={closeMobileMenu}>
            <BrandLogo />
          </Link>

          {/* --- DESKTOP NAVIGATION --- */}
          <nav ref={navMenuRef} className="hidden items-center space-x-8 lg:flex">
            {navLinks.map((link, idx) => (
              <div 
                key={link.name} 
                className="relative"
                onMouseEnter={() => link.subLinks && setActiveDropdown(idx)}
                onMouseLeave={() => setActiveDropdown(null)}
              >
                {link.onClick ? (
                  <button
                    type="button"
                    onClick={link.onClick}
                    className="flex cursor-pointer items-center gap-1 text-sm font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:text-[#D89B2B]"
                  >
                    {link.name}
                    {link.subLinks && (
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${activeDropdown === idx ? "rotate-180 text-[#D89B2B]" : ""}`}
                      />
                    )}
                  </button>
                ) : (
                  <Link
                    href={link.href}
                    className="flex items-center gap-1 cursor-pointer text-sm font-semibold uppercase tracking-wider transition-colors hover:text-[#D89B2B]"
                  >
                    {link.name}
                    {link.subLinks && <ChevronDown size={14} className={`transition-transform duration-200 ${activeDropdown === idx ? "rotate-180 text-[#D89B2B]" : ""}`} />}
                  </Link>
                )}
                
                {/* Desktop Dropdown Menu */}
                {link.subLinks && activeDropdown === idx && (
                  <div className="absolute left-0 top-full pt-6 min-w-[220px]">
                    <div className="overflow-hidden border border-gray-200 bg-white shadow-xl animate-in fade-in slide-in-from-top-2 duration-200">
                      {link.subLinks.map((subLink, subIdx) => (
                        <Link
                          key={subLink.name}
                          // Use object notation for secure Next.js hash routing
                          href={
                            subLink.href.includes('#') 
                            ? { pathname: subLink.href.split('#')[0], hash: subLink.href.split('#')[1] }
                            : subLink.href
                          }
                          className={`block cursor-pointer px-5 py-3 text-xs font-semibold uppercase tracking-widest text-[#344059] transition-colors hover:bg-[#f8f6f1] hover:text-[#D89B2B] ${subIdx !== 0 ? 'border-t border-gray-100' : ''}`}
                          onClick={() => setActiveDropdown(null)}
                        >
                          {subLink.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* --- DESKTOP LOGIN & CTA --- */}
          <div className="hidden items-center space-x-4 lg:flex">
            <HeaderButton variant="primary" href={{ pathname: '/get-involved', hash: 'legacy-donor' }}>
              Donate Today
            </HeaderButton>
          </div>

          {/* --- MOBILE CTA & MENU TOGGLE --- */}
          <div className="flex items-center gap-3 sm:gap-4 lg:hidden">
            <HeaderButton
              variant="primary"
              size="compact"
              href={{ pathname: "/get-involved", hash: "legacy-donor" }}
              onClick={closeMobileMenu}
            >
              Donate
            </HeaderButton>

            <button
              type="button"
              className="-mr-1.5 inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[#344059] transition-colors hover:text-[#D89B2B]"
              onClick={() => {
                if (mobileMenuOpen) {
                  closeMobileMenu();
                } else {
                  setMobileMenuOpen(true);
                }
              }}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            >
              {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
            </button>
          </div>
        </div>
      </div>

      {/* --- MOBILE FULLSCREEN MENU --- */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex h-[100dvh] w-full flex-col overflow-y-auto bg-white px-6 pt-28 pb-12 animate-in fade-in duration-200 lg:hidden">
          <div className="flex flex-col space-y-6 w-full max-w-sm mx-auto">
            {navLinks.map((link, idx) => (
              <div key={link.name} className="flex flex-col border-b border-gray-100 pb-4">
                <div className="flex items-center justify-between">
                  {link.onClick ? (
                    <button
                      type="button"
                      onClick={link.onClick}
                      className="cursor-pointer text-left text-2xl font-black uppercase tracking-tight text-[#344059]"
                    >
                      {link.name}
                    </button>
                  ) : (
                    <Link
                      href={link.href}
                      className="text-2xl font-black uppercase tracking-tight text-[#344059]"
                      onClick={closeMobileMenu}
                    >
                      {link.name}
                    </Link>
                  )}
                  {link.subLinks && (
                    <button 
                      onClick={() => setExpandedMobileSection(expandedMobileSection === idx ? null : idx)}
                      className="p-2 text-[#D89B2B]"
                    >
                      <ChevronDown size={24} className={`transition-transform duration-300 ${expandedMobileSection === idx ? "rotate-180" : ""}`} />
                    </button>
                  )}
                </div>
                
                {/* Mobile Accordion Sub-links */}
                {link.subLinks && expandedMobileSection === idx && (
                  <div className="mt-4 flex flex-col space-y-4 pl-4 border-l-2 border-[#D89B2B] animate-in slide-in-from-top-2">
                    {link.subLinks.map((subLink) => (
                      <Link
                        key={subLink.name}
                        href={
                          subLink.href.includes('#') 
                          ? { pathname: subLink.href.split('#')[0], hash: subLink.href.split('#')[1] }
                          : subLink.href
                        }
                        className="text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-[#D89B2B]"
                        onClick={closeMobileMenu}
                      >
                        {subLink.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}