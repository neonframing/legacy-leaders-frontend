import { notFound } from "next/navigation";
import BlogPost, { postMetadata } from "@/components/routes/BlogPost";
import BlogNew, { blogNewMetadata } from "@/components/routes/BlogNew";
import BlogEdit, { blogEditMetadata } from "@/components/routes/BlogEdit";
import ProfileView, { profileMetadata } from "@/components/routes/ProfileView";
import ProfileEdit, { profileEditMetadata } from "@/components/routes/ProfileEdit";


function decodeSegments(segments = []) {
  return segments.map((seg) => {
    try {
      return decodeURIComponent(seg);
    } catch {
      return seg;
    }
  });
}

export async function generateMetadata({ params }) {
  const { slug: rawSlug } = await params;
  const slug = decodeSegments(rawSlug);
  if (slug.length === 1) return slug[0] === "new" ? blogNewMetadata : postMetadata(slug[0]);
  if (slug.length === 2 && slug[1] === "edit" && slug[0] !== "profile") {
    return blogEditMetadata;
  }
  if (slug[0] === "profile" && slug.length === 2) {
    return slug[1] === "edit" ? profileEditMetadata : profileMetadata(slug[1]);
  }
  return {};
}

export default async function BlogRoute({ params }) {
  const { slug: rawSlug } = await params;
  const slug = decodeSegments(rawSlug);
  if (slug.length === 1) return slug[0] === "new" ? <BlogNew /> : <BlogPost slug={slug[0]} />;
  if (slug.length === 2 && slug[1] === "edit" && slug[0] !== "profile") {
    return <BlogEdit slug={slug[0]} />;
  }
  if (slug[0] === "profile" && slug.length === 2) {
    return slug[1] === "edit" ? <ProfileEdit /> : <ProfileView username={slug[1]} />;
  }
  notFound();
}
