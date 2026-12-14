
out = File.open("C:/Users/luke/AppData/Roaming/creator-hub/Scenes/dcl-labyrinthia/tilework/inspect_skp.txt", 'w')
begin
  m = Sketchup.active_model
  out.puts "model #{m.path} units? #{m.options['UnitsOptions']['LengthUnit']}"
  def bb(b) ; "min=#{b.min.to_a.map{|v| v.to_m.round(3)}} max=#{b.max.to_a.map{|v| v.to_m.round(3)}} size=#{[b.width,b.height,b.depth].map{|v| v.to_m.round(3)}}" ; end
  m.entities.each do |e|
    next unless e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Face)
    if e.is_a?(Sketchup::Face) then next end
    name = e.name.to_s
    dname = e.respond_to?(:definition) ? e.definition.name : ''
    out.puts "#{e.class.name.split('::').last} name='#{name}' def='#{dname}' layer='#{e.layer.name}' hidden=#{e.hidden?} #{bb(e.bounds)} origin=#{e.transformation.origin.to_a.map{|v| v.to_m.round(3)}} mat=#{e.material ? e.material.name : '-'}"
    ents = e.respond_to?(:definition) ? e.definition.entities : e.entities
    faces = ents.grep(Sketchup::Face).size
    subs = ents.select{|x| x.is_a?(Sketchup::Group) || x.is_a?(Sketchup::ComponentInstance)}
    mats = ents.grep(Sketchup::Face).map{|f| f.material ? f.material.name : '-'}.uniq
    out.puts "    faces=#{faces} subs=#{subs.size} mats=#{mats.inspect}"
    subs.first(8).each{|s| out.puts "      sub #{s.class.name.split('::').last} '#{s.name}' def='#{s.respond_to?(:definition) ? s.definition.name : ''}' #{bb(s.bounds)}"}
  end
  out.puts "loose faces: #{m.entities.grep(Sketchup::Face).size}"
  out.puts "materials: " + m.materials.map{|x| "#{x.name}#{x.texture ? '(tex '+x.texture.filename.to_s+' '+x.texture.image_width.to_s+'x'+x.texture.image_height.to_s+')' : ''}"}.join(', ')
  out.puts "tags: " + m.layers.map{|l| "#{l.name}:#{l.visible?}"}.join(', ')
  out.puts "exporters: " + Sketchup.respond_to?(:file_new).to_s
rescue => ex
  out.puts "ERR #{ex} #{ex.backtrace.first(3)}"
ensure
  out.close
end
Sketchup.quit
